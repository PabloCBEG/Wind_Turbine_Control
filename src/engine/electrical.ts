/**
 * Modelo dinámico del DFIG, su convertidor y la conexión a la red, por unidad y en ejes giratorios unidos a la tensión de red.
 *
 * Estado: flujos del estátor y del rotor, energía del bus de continua y corriente del convertidor de red.
 *   dψ_s/dt = ω_b·(v_s − R_s·i_s − jψ_s)      dψ_r/dt = ω_b·(v_r − R_r·i_r − j·s·ψ_r)      dE_cc/dt = P_rotor − P_red − pérdidas
 * El convertidor del rotor controla la corriente del rotor (par y reactiva) y el de red mantiene la tensión del bus.
 * Los transistores no se conmutan uno a uno: se usa su tensión media. Se integra con Runge-Kutta 4 a 0,2 ms.
 * Corrientes positivas hacia la máquina; la red es ideal, de tensión y frecuencia fijas.
 */
import { GENERATOR as G, POWER_ELECTRONICS as PE } from '../model/turbine';
import {
  airGapPower, assemble, BASE, converterLoss, disconnected, phasors, REACTANCE, synchronousSpeed, windageLoss, type GeneratorState,
} from './generator';

export const SUBSTEP = 2e-4;
const OMEGA = 2 * Math.PI * G.gridFrequency, S = BASE.power;
const { stator: Xs, rotor: Xr, mutual: Xm } = REACTANCE, DET = Xs * Xr - Xm * Xm, LEAK = DET / Xs;
/** Energía del bus a su tensión nominal, en segundos de potencia base. */
const DC_ENERGY = (0.5 * PE.dcCapacitance * PE.dcVoltage ** 2) / S;
/** Tensión máxima del rotor, por unidad del estátor, con el bus a su tensión nominal. */
const ROTOR_LIMIT = ((PE.dcVoltage / Math.SQRT2) * G.turnsRatio) / BASE.voltage;
const SCOPE = 100, SCOPE_EVERY = 5; // 100 muestras de 1 ms

export type Breaker = 'abierto' | 'magnetizando' | 'cerrado';
export interface ElectricalState extends GeneratorState {
  breaker: Breaker;
  /** Tensión del bus de continua, V, y extremos en el último paso. */
  dcVoltage: number;
  /** Potencia que el convertidor de red entrega en bornes, W, y su corriente, A. */
  gridSidePower: number; gridSideCurrent: number;
  /** Diferencia entre la tensión del estátor y la de la red antes de conectar, por unidad. */
  syncError: number | null;
}
/** Formas de onda de los últimos 100 ms: tiempo en ms, tensiones de fase en V y corrientes en A. */
export interface Scope { t: number[]; voltage: number[][]; stator: number[][]; rotor: number[][]; dc: number[] }
export interface Order { torque: number; reactive: number; enable: boolean }

export class Electrical {
  breaker: Breaker = 'abierto';
  private sd = 0; private sq = 0; private rd = 0; private rq = 0; // flujos
  private dc = 1; private ig = 0; // (V_cc / nominal)² y corriente activa del convertidor de red, saliente
  private xd = 0; private xq = 0; private xdc = 0; // integradores
  private ramp = 0; private idle = 0; private time = 0; private slipAngle = 0;
  private state: GeneratorState = disconnected(1); private syncError: number | null = null; private tick = 0;
  private ring = Array.from({ length: SCOPE }, () => new Float64Array(8)); private head = 0;

  constructor(private resistance = 1) {}

  /** Empieza ya conectado y en equilibrio. */
  settle(torque: number, speed: number, reactive: number) {
    const slip = 1 - speed / synchronousSpeed, x = phasors(airGapPower(torque, speed), slip, reactive / S, this.resistance);
    this.breaker = 'cerrado'; this.ramp = 1;
    const [a, b] = x.stator, [c, d] = x.rotor;
    this.sd = -Xs * a + Xm * c; this.sq = -Xs * b + Xm * d; this.rd = Xr * c - Xm * a; this.rq = Xr * d - Xm * b;
    // En equilibrio el integrador aporta solo la caída en la resistencia: el resto lo pone el desacoplo.
    this.xd = G.rotorResistance * this.resistance * c; this.xq = G.rotorResistance * this.resistance * d;
    const rotorPower = -(x.rotorVoltage[0] * c + x.rotorVoltage[1] * d), rotorLoss = converterLoss(Math.hypot(c, d) * BASE.current * G.turnsRatio) / S;
    this.ig = rotorPower - rotorLoss - converterLoss(Math.abs(rotorPower) * BASE.current) / S; this.xdc = this.ig;
    this.step(0.2, speed, { torque, reactive, enable: true });
  }

  /** Avanza `dt` segundos con la velocidad constante. Devuelve el par medio que opone al eje, N·m. */
  step(dt: number, speed: number, order: Order): number {
    const slip = 1 - speed / synchronousSpeed, Rs = G.statorResistance * this.resistance, Rr = G.rotorResistance * this.resistance;
    const n = Math.max(1, Math.round(dt / SUBSTEP)), h = dt / n;
    const closed = () => this.breaker === 'cerrado';

    // Consigna de corriente del rotor: el equilibrio que da el par y la reactiva pedidos.
    const x = closed() && order.enable ? phasors(airGapPower(order.torque, speed), slip, order.reactive / S, this.resistance) : null;
    const sum = { airGap: 0, ps: 0, pr: 0, q: 0, is: 0, ir: 0, vr: 0, pg: 0, ig: 0 };

    for (let i = 0; i < n; i++) {
      if (this.breaker === 'abierto') {
        if (!order.enable) break;
        this.breaker = 'magnetizando'; this.ramp = 0; this.sd = this.sq = this.rd = this.rq = this.xd = this.xq = 0;
      }
      const on = closed();
      if (!on) this.ramp = Math.min(1, this.ramp + h / PE.magnetizingTime);
      // Sin par ni reactiva, y también antes de conectar, el rotor solo magnetiza: V = j·Xm·I_r.
      const refD = x ? x.rotor[0] : 0, refQ = x ? x.rotor[1] : -this.ramp / Xm;

      const currents = (sd: number, sq: number, rd: number, rq: number) => on
        ? [(Xr * sd - Xm * rd) / DET, (Xr * sq - Xm * rq) / DET, (Xs * rd - Xm * sd) / DET, (Xs * rq - Xm * sq) / DET]
        : [0, 0, rd / Xr, rq / Xr];
      const [isd, isq, ird, irq] = currents(this.sd, this.sq, this.rd, this.rq);

      // Convertidor del rotor: PI de corriente con desacoplo y límite por la tensión del bus.
      const kp = (PE.rotorLoop * (on ? LEAK : Xr)) / OMEGA, ki = (kp * PE.rotorLoop) / 4, ed = refD - ird, eq = refQ - irq;
      let vd = kp * ed + this.xd - slip * this.rq, vq = kp * eq + this.xq + slip * this.rd;
      const limit = ROTOR_LIMIT * Math.sqrt(this.dc), size = Math.hypot(vd, vq);
      if (size > limit) { vd *= limit / size; vq *= limit / size; } else { this.xd += ki * ed * h; this.xq += ki * eq * h; }

      // Convertidor de red: PI sobre la energía del bus.
      const eDc = this.dc - 1, wanted = 2 * 0.9 * PE.dcLoop * DC_ENERGY * eDc + this.xdc;
      const igRef = Math.max(-PE.maxGridCurrent, Math.min(PE.maxGridCurrent, wanted));
      if (igRef === wanted) this.xdc += DC_ENERGY * PE.dcLoop ** 2 * eDc * h;
      const loss = (converterLoss(Math.hypot(ird, irq) * BASE.current * G.turnsRatio) + converterLoss(Math.abs(this.ig) * BASE.current)) / S;

      const f = (sd: number, sq: number, rd: number, rq: number, ig: number) => {
        const [a, b, c, d] = currents(sd, sq, rd, rq), pr = -(vd * c + vq * d);
        return [on ? OMEGA * (1 - Rs * a + sq) : 0, on ? OMEGA * (-Rs * b - sd) : 0, OMEGA * (vd - Rr * c + slip * rq), OMEGA * (vq - Rr * d - slip * rd),
          (pr - loss - ig) / DC_ENERGY, (igRef - ig) / PE.gridLag];
      };
      const { sd, sq, rd, rq, ig } = this;
      const k1 = f(sd, sq, rd, rq, ig), at = (k: number[], g: number) => f(sd + g * k[0], sq + g * k[1], rd + g * k[2], rq + g * k[3], ig + g * k[5]);
      const k2 = at(k1, h / 2), k3 = at(k2, h / 2), k4 = at(k3, h), add = (j: number) => (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]);
      this.sd += add(0); this.sq += add(1); this.rd += add(2); this.rq += add(3); this.dc = Math.max(0.01, this.dc + add(4)); this.ig += add(5);
      if (!on) { this.sd = (Xm * this.rd) / Xr; this.sq = (Xm * this.rq) / Xr; }
      this.time += h; this.slipAngle = (this.slipAngle + slip * OMEGA * h) % (2 * Math.PI);

      sum.airGap += this.sq * isd - this.sd * isq; sum.ps -= isd; sum.q += isq; sum.pr -= vd * ird + vq * irq; sum.pg += this.ig;
      sum.is += isd * isd + isq * isq; sum.ir += ird * ird + irq * irq; sum.vr += Math.hypot(vd, vq); sum.ig += Math.abs(this.ig);
      if (++this.tick % SCOPE_EVERY === 0) { this.ring[this.head].set([this.time, -isd, -isq, ird, irq, this.slipAngle, Math.sqrt(this.dc), on ? 1 : 0]); this.head = (this.head + 1) % SCOPE; }

      if (!on) {
        // Tensión que induce el rotor en el estátor abierto: j·ψ_s. Se cierra cuando iguala a la de red.
        this.syncError = Math.hypot(-this.sq - 1, this.sd);
        if (!order.enable) this.open();
        else if (this.ramp >= 1 && this.syncError < PE.syncTolerance) { this.breaker = 'cerrado'; this.syncError = null; this.idle = 0; }
      } else if (order.enable) this.idle = 0;
      else if ((this.idle += h) > 0.1 && Math.hypot(isd, isq) < 0.05) { this.open(); break; } // abre sin corriente
    }

    if (this.breaker !== 'cerrado') { this.state = disconnected(slip); return 0; }
    const airGap = sum.airGap / n, torque = (airGap * S) / synchronousSpeed + windageLoss(speed) / speed;
    this.state = assemble({
      torque, speed, airGap: airGap * S, statorPower: (sum.ps / n) * S, rotorPower: (sum.pr / n) * S, is: Math.sqrt(sum.is / n), ir: Math.sqrt(sum.ir / n), vr: sum.vr / n,
      gridSide: sum.ig / n, gridSidePower: (sum.pg / n) * S, reactive: (sum.q / n) * S, limited: !!x?.limited, resistance: this.resistance,
    });
    return torque;
  }

  /** Pérdida de la red: el interruptor abre al momento y la corriente se corta. */
  open() {
    this.breaker = 'abierto'; this.syncError = null; this.idle = 0; this.dc = 1; this.ig = this.xdc = 0;
    this.sd = this.sq = this.rd = this.rq = 0;
  }

  get sample(): ElectricalState {
    return { ...this.state, breaker: this.breaker, dcVoltage: PE.dcVoltage * Math.sqrt(this.dc), gridSidePower: this.ig * S, gridSideCurrent: Math.abs(this.ig) * BASE.current, syncError: this.syncError };
  }

  scope(): Scope {
    const rows = Array.from({ length: SCOPE }, (_, i) => this.ring[(this.head + i) % SCOPE]).filter((r) => r[0] > 0), end = rows.at(-1)?.[0] ?? 0;
    const phases = (f: (r: Float64Array, shift: number) => number) => [0, 1, 2].map((k) => rows.map((r) => f(r, (-2 * Math.PI * k) / 3)));
    const wave = (d: number, q: number, angle: number) => d * Math.cos(angle) - q * Math.sin(angle);
    const vPeak = (BASE.voltage * Math.SQRT2) / Math.sqrt(3), iPeak = Math.SQRT2 * BASE.current;
    return {
      t: rows.map((r) => (r[0] - end) * 1000),
      voltage: phases((r, k) => vPeak * Math.cos(OMEGA * r[0] + k)),
      stator: phases((r, k) => iPeak * wave(r[1], r[2], OMEGA * r[0] + k)),
      rotor: phases((r, k) => iPeak * G.turnsRatio * wave(r[3], r[4], r[5] + k)),
      dc: rows.map((r) => r[6] * PE.dcVoltage),
    };
  }
}

/** Transformador elevador: pérdidas y reactiva que consume para una potencia en bornes. */
export function transformer(active: number, reactive: number, t: { reactance: number; resistance: number; noLoad: number }) {
  const i2 = (active ** 2 + reactive ** 2) / S ** 2, losses = (t.resistance * i2 + t.noLoad) * S;
  return { losses, active: active - losses, reactive: reactive - t.reactance * i2 * S };
}
