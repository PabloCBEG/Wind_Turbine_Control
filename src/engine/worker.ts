/** Hilo de cálculo: avanza la simulación al ritmo del reloj y publica su estado unas 30 veces por segundo. */
import { runScenario } from './experiment';
import { RECORD_EVERY, type Reply, type Request } from './protocol';
import { GUST_TIME, powerPoint, Simulation, STEP, type Sample } from './simulation';

const send = (m: Reply) => postMessage(m);
const pause = () => new Promise((r) => setTimeout(r));

let sim: Simulation | null = null, running = true, scale = 1, pending = 0, steps = 0, gustEnd = 0, last = 0;
let history: Sample[] = [], timer: ReturnType<typeof setInterval> | undefined;

function publish() {
  if (!sim) return;
  send({ type: 'frame', frame: { sample: sim.sample(), sections: sim.sections(), history, scope: sim.scope(), log: sim.monitor.log, canRearm: sim.canRearm, gusting: sim.time < gustEnd, pending } });
  history = [];
}
function tick() {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); // si el equipo no llega, el reloj simulado se retrasa
  last = now;
  if (!sim || !running) return;
  pending += dt * scale;
  while (pending >= STEP) { sim.step(); pending -= STEP; if (++steps % RECORD_EVERY === 0) history.push(sim.sample()); }
  publish();
}
function start(inputs = {}) {
  sim = new Simulation(inputs); pending = steps = gustEnd = 0; history = [sim.sample()]; last = performance.now();
  timer ??= setInterval(tick, 33);
  publish();
}

onmessage = async ({ data: m }: MessageEvent<Request>) => {
  switch (m.type) {
    case 'inputs': if (sim) sim.set(m.patch); else start(m.patch); if (!running) publish(); break;
    case 'clock': running = m.running; scale = m.scale; if (!running) publish(); break; // al pausar, números y escena muestran el mismo instante
    case 'gust': if (sim && sim.time >= gustEnd) { sim.gust(); gustEnd = sim.time + GUST_TIME; } break;
    case 'rearm': sim?.rearm(); break;
    case 'restart': start(sim?.inputs); break;
    case 'curve': {
      const points = [];
      for (let v = 3; v <= 25; v += 0.5) { points.push(powerPoint({ ...m.inputs, wind: v })); await pause(); }
      send({ type: 'curve', id: m.id, points });
      break;
    }
    case 'experiment': {
      const runs: Sample[][] = [];
      for (const [i, s] of m.scenarios.entries()) {
        const g = runScenario(s);
        for (let r = g.next(); ; r = g.next()) {
          if (r.done) { runs.push(r.value); break; }
          send({ type: 'progress', id: m.id, done: (i + r.value) / m.scenarios.length }); await pause();
        }
      }
      send({ type: 'experiment', id: m.id, runs });
    }
  }
};
