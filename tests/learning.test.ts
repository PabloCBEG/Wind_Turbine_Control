import { describe, expect, it } from 'vitest';
import { CHALLENGES, type LiveChallenge, type TestChallenge } from '../src/content/challenges';
import { EXERCISES, draw, grade, readings } from '../src/content/exercises';
import { LESSONS } from '../src/content/lessons';
import { runScenario, summarize } from '../src/engine/experiment';
import { DEFAULTS, Simulation, type Inputs, type Sample } from '../src/engine/simulation';
import { merge } from '../src/ui/progress';

const problem = (id: string, d: Record<string, number>) => ({ exercise: EXERCISES.find((e) => e.id === id)!, d });
describe('contenido', () => {
  it('cada lección tiene identificador propio, dos ejercicios y preguntas con respuesta válida', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(11);
    for (const l of LESSONS) {
      expect(EXERCISES.filter((e) => e.lesson === l.id).length, l.id).toBe(2);
      for (const s of l.steps) { expect(s.question.options[s.question.answer], s.title).toBeTruthy(); expect(new Set(s.question.options).size).toBe(s.question.options.length); expect(s.conditions.length).toBeGreaterThan(0); }
    }
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
    expect(EXERCISES.every((e) => LESSONS.some((l) => l.id === e.lesson))).toBe(true);
  });
  it('los ejercicios dan la solución escrita a mano', () => {
    const right: [string, Record<string, number>, number][] = [
      ['area', { d: 100 }, 7853.98], ['energia-horas', { p: 2.4, h: 10 }, 24], ['potencia-viento', { v: 10 }, 7.637], ['tsr', { n: 12, v: 10 }, 7.917], ['ataque', { f: 12, t: 3.5, b: 1 }, 7.5],
      ['sustentacion', { w: 50, c: 2, l: 1 }, 3062.5], ['aceleracion', { a: 3.2, r: 2.2 }, 0.2185], ['energia-giro', { n: 12 }, 34.507], ['deslizamiento', { n: 11 }, -6.7], ['par', { p: 5.3, n: 12 }, 4.2176],
      ['corriente', { s: 4.2, v: 950 }, 2552.5], ['factor-potencia', { p: 3, q: 1.6 }, 0.8824], ['giro-gondola', { a: 24 }, 80], ['proporcional', { e: 2, g: 0.5 }, 1.0787], ['momento-torre', { t: 750 }, 65.7],
      ['hooke', { s: 84, e: 210 }, 0.04], ['turbulencia', { v: 12, i: 0.16 }, 2.336], ['temperatura', { q: 120, h: 3 }, 60], ['factor-capacidad', { e: 14.5 }, 33.08], ['energia-anual', { p: 5, c: 30 }, 13.149],
      ['vida-fatiga', { s: 10, m: 10 }, 2.868], ['disponibilidad', { f: 1800, r: 75 }, 96],
    ];
    expect(right.length).toBe(EXERCISES.length);
    for (const [id, d, value] of right) { const a = problem(id, d).exercise.answer(d); expect(Math.abs(a / value - 1), id).toBeLessThan(2e-3); }
  });
  it('corrige con coma o punto, con millares y con signo, y rechaza lo que no es', () => {
    expect(readings('1.234,5')).toContain(1234.5); expect(readings('7,85')).toContain(7.85); expect(readings('7.85')).toContain(7.85); expect(readings('7.854')).toContain(7854); expect(readings('−6,7')).toContain(-6.7);
    for (const t of ['', 'abc', '3 MW', '1e5', '--2']) expect(readings(t), t).toEqual([]);
    const area = problem('area', { d: 100 }); for (const t of ['7854', '7.854', '7 854', '7.853,98', '7900']) expect(grade(area, t), t).toBe(true); for (const t of ['7,9', '31416', '8100', '']) expect(grade(area, t), t).toBe(false);
    const d = problem('disponibilidad', { f: 1800, r: 75 }); expect(grade(d, '96')).toBe(true); expect(grade(d, '95,8')).toBe(false); // el margen del 2 % aceptaría casi todo
    const s = problem('deslizamiento', { n: 11 }); expect(grade(s, '-6,7')).toBe(true); expect(grade(s, '6,7')).toBe(false);
  });
  it('«otros datos» cambia los datos', () => { for (const e of EXERCISES) { const a = draw(e); expect(draw(e, a.d).d).not.toEqual(a.d); } });
});

const live = (id: string) => CHALLENGES.find((c) => c.id === id) as LiveChallenge;
/** Mayor número de segundos seguidos cumpliendo el reto. */
function attempt(id: string, action: Partial<Inputs>, seconds: number) {
  const c = live(id), s = new Simulation({ ...DEFAULTS, wind: 8 }); s.set(c.start);
  s.run(5); s.set(action);
  let held = 0, best = 0;
  for (let i = 0; i < seconds * 10; i++) { s.run(0.1); held = c.goals(s.sample(), s.inputs).every((g) => g.ok) ? held + 0.1 : 0; best = Math.max(best, held); }
  return best;
}
describe('retos: sin hacer nada no se superan y tienen solución', () => {
  it.each([['arranque', { order: 'marcha' }, 90], ['optimo', { autoYaw: true, torqueGain: 1 }, 170], ['medida', { autoPitch: false, pitch: 13.6 }, 120], ['cargas', { autoPitch: false, pitch: 4 }, 70]] as [string, Partial<Inputs>, number][])('%s', (id, action, seconds) => {
    expect(attempt(id, {}, 60)).toBeLessThan(live(id).hold / 2);
    expect(attempt(id, action, seconds)).toBeGreaterThan(live(id).hold);
  });
  it('ajuste: el control de NREL no basta y otro sí', () => {
    const c = CHALLENGES.find((x) => x.id === 'ajuste') as TestChallenge;
    const run = (t: Partial<Inputs>) => { const g = runScenario(c.scenario({ ...DEFAULTS, ...t })); let r = g.next(); while (!r.done) r = g.next(); return c.goals(summarize(r.value as Sample[])).every((x) => x.ok); };
    expect(run({})).toBe(false); expect(run({ kp: 3, ki: 2 })).toBe(true);
  });
});

it('unir progreso no pierde nada y descarta datos con otra forma', () => {
  const a = { answers: ['x'], exercises: [], challenges: ['a'], faults: [], exam: 4 };
  expect(merge(a, { answers: ['y', 'x', 3], exam: 7 })).toEqual({ ...a, answers: ['x', 'y'], exam: 7 });
  for (const bad of [null, 3, 'a', { answers: 'x', exam: 99 }, []]) expect(merge(a, bad)).toEqual(a);
});
