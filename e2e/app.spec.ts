import { EXERCISES } from '../src/content/exercises';
import { flapShape, stationRadius } from '../src/engine/aero';
import { LESSONS } from '../src/content/lessons';
import { expect, test, type Page } from '@playwright/test';
import { PARTS } from '../src/content/parts';

type Lab = {
  scene: import('three').Scene; camera: import('three').Camera; motion: { azimuth: number; twist: number };
  store: { getState: () => Record<string, unknown> & { set: (p: object) => void } };
  gl: import('three').WebGLRenderer; lab: { getState: () => { inputs: import('../src/engine/simulation').Inputs } };
  live: { stamp: number; frame: { sample: import('../src/engine/simulation').Sample; sections: import('../src/engine/aero').Section[][] } | null };
};
declare global { interface Window { __lab: Lab } }

const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = []; errors.set(page, list);
  page.on('pageerror', (e) => list.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') list.push(m.text()); });
  await page.goto('/');
  await page.waitForFunction(() => window.__lab?.scene.children.length > 3 && window.__lab.live.frame);
});
test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus) { // distingue una orden perdida de una escena que no se redibuja
    const state = () => page.evaluate(() => ({ now: performance.now(), frames: window.__lab.gl.info.render.frame, stamp: window.__lab.live.stamp, inputs: window.__lab.lab.getState().inputs, time: window.__lab.live.frame?.sample.time }));
    const a = await state(); await page.waitForTimeout(1000);
    console.log(`Estado tras el fallo de «${info.title}»: ${JSON.stringify([a, await state()])}`);
  }
  expect(errors.get(page)).toEqual([]);
});

/** Espera a que se dibujen tres fotogramas más, tarde lo que tarde el equipo. */
const redrawn = async (page: Page) => {
  const frame = () => page.evaluate(() => window.__lab.gl.info.render.frame);
  const start = await frame(); await expect.poll(frame).toBeGreaterThan(start + 2);
};

/** Caja envolvente, en metros, de lo que se está dibujando de un componente. */
const drawn = (page: Page, part: string) => page.evaluate((id) => {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let n = 0;
  window.__lab.scene.updateMatrixWorld(true);
  window.__lab.scene.traverse((o) => {
    const m = o as import('three').Mesh; if (!m.isMesh || o.userData.part !== id) return;
    const p = m.geometry.getAttribute('position'), v = m.position.clone(); n++;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p as never, i).applyMatrix4(m.matrixWorld); v.toArray().forEach((c, k) => { lo[k] = Math.min(lo[k], c); hi[k] = Math.max(hi[k], c); }); }
  });
  return { n, lo, hi };
}, part);
const sample = (page: Page) => page.evaluate(() => window.__lab.live.frame!.sample);
const pause = (page: Page) => page.getByRole('button', { name: 'Pausar' }).click();
const panel = (page: Page, name: string) => page.getByRole('navigation', { name: 'Laboratorio' }).getByRole('button', { name }).click();

test('todos los componentes se dibujan, se seleccionan y abren su ficha', async ({ page }) => {
  for (const p of PARTS) {
    await page.locator(`[data-part="${p.id}"]`).click();
    await expect(page.locator('.card h2')).toHaveText(p.name);
    expect((await drawn(page, p.id)).n, p.id).toBeGreaterThan(0);
  }
});

test('lo dibujado mide lo que dicen los datos de NREL', async ({ page }) => {
  await pause(page);
  await page.getByRole('button', { name: 'Restablecer' }).click(); // vuelve a azimut 0 y sigue girando
  await pause(page);
  await redrawn(page);
  const turned = await page.evaluate(() => window.__lab.motion.azimuth % ((2 * Math.PI) / 3));
  const blades = await drawn(page, 'palas'), tower = await drawn(page, 'torre');
  expect(blades.n).toBe(3);
  expect(await page.evaluate(() => { let bad = 0; window.__lab.scene.traverse((o) => { if (!o.matrixWorld.elements.every(Number.isFinite)) bad++; }); return bad; })).toBe(0);
  // Pala más alta: la conicidad (2,5° a barlovento) y la inclinación (5°) se restan arriba; abajo alejan la punta de la torre.
  const tilt = (5 * Math.PI) / 180, cone = (2.5 * Math.PI) / 180;
  const tip = Math.max(...[0, 1, 2].map((i) => 90 + 63 * (Math.sin(tilt) * Math.sin(cone) + Math.cos(tilt) * Math.cos(cone) * Math.cos(turned + (i * 2 * Math.PI) / 3))));
  expect(Math.abs(blades.hi[1] - tip)).toBeLessThan(0.3);
  expect(Math.abs(tower.hi[1] / 87.6 - 1)).toBeLessThan(0.01);
  // Holgura entre la punta inferior y la torre.
  expect(blades.hi[0]).toBeLessThan(-1.9);
});

test('un clic sobre la escena selecciona la pieza visible', async ({ page }) => {
  await pause(page);
  await page.getByRole('button', { name: 'Generador', exact: true }).click();
  await page.waitForTimeout(2500);
  const box = (await page.locator('canvas[data-engine]').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.card h2')).toHaveText('Estátor');
});

test('el generador gira 97 veces más rápido que el rotor', async ({ page }) => {
  const { omega } = await sample(page);
  await expect(page.getByTestId('gen-rpm')).toHaveText(`${Math.round((omega * 97 * 30) / Math.PI)} rpm`);
  const turn = () => page.evaluate(() => {
    let a = 0, b = 0;
    window.__lab.scene.traverse((o) => { if (o.userData.part === 'buje') a = o.parent!.parent!.rotation.x; if (o.userData.part === 'rotor-generador') b = o.parent!.parent!.rotation.x; });
    return [a - window.__lab.motion.twist, b]; // el eje lento se retuerce unas décimas de grado entre rotor y multiplicadora
  });
  const [a0, b0] = await turn();
  // Se espera al siguiente fotograma, no un tiempo fijo: sin GPU puede tardar más de un segundo.
  await expect.poll(async () => (await turn())[0]).toBeGreaterThan(a0);
  const [a1, b1] = await turn();
  expect((b1 - b0) / (a1 - a0)).toBeCloseTo(-97, 6);
});

test('despiece, corte, ocultar, paso y orientación actúan sobre la geometría', async ({ page }) => {
  await pause(page);
  await redrawn(page);
  const before = await drawn(page, 'cubierta');
  await page.locator('#despiece').fill('100');
  await expect.poll(async () => (await drawn(page, 'cubierta')).lo[1]).toBeGreaterThan(before.lo[1] + 10);
  await page.locator('#despiece').fill('0');
  const solid = await drawn(page, 'cubierta');
  await page.getByRole('button', { name: 'Corte' }).click();
  await expect.poll(async () => (await drawn(page, 'cubierta')).n).toBe(solid.n + 1); // añade la tapa del corte
  await page.getByRole('button', { name: 'Ocultar Freno mecánico' }).click();
  await expect.poll(async () => (await drawn(page, 'freno')).n).toBe(0);
  // Posición a lo largo del viento del borde de ataque: al ir a bandera debe girar hacia barlovento.
  const leadingEdge = () => page.evaluate(() => {
    let x = 0, best = -1e9;
    window.__lab.scene.updateMatrixWorld(true);
    window.__lab.scene.traverse((o) => {
      const m = o as import('three').Mesh; if (!m.isMesh || o.userData.part !== 'palas') return;
      const p = m.geometry.getAttribute('position'), v = m.position.clone();
      for (let i = 0; i < p.count; i++) if (p.getZ(i) > best) { best = p.getZ(i); x = v.fromBufferAttribute(p as never, i).applyMatrix4(m.matrixWorld).x; }
    });
    return x;
  });
  const flat = await leadingEdge();
  await page.getByRole('button', { name: 'Paso automático' }).click();
  await page.locator('#paso').fill('90');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(async () => (await sample(page)).pitch, { timeout: 25000 }).toBeCloseTo(Math.PI / 2, 2); // 8° por segundo
  await expect.poll(leadingEdge).toBeLessThan(flat - 1);
  const centre = async () => { const b = await drawn(page, 'buje'); return (b.lo[2] + b.hi[2]) / 2; };
  await panel(page, 'Control');
  await page.getByRole('button', { name: 'Orientación automática' }).click();
  await page.locator('#orientacion').fill('60'); // horario desde arriba: el buje pasa de −X hacia −Z, a 0,3° por segundo
  await page.locator('#tiempo').selectOption('5');
  await expect(page.getByTestId('motores')).toContainText('girando');
  await expect.poll(centre, { timeout: 60000 }).toBeLessThan(-0.8);
});

test('los dos modos cambian la escena sin errores', async ({ page }) => {
  await page.getByRole('button', { name: 'Presentación' }).click();
  await expect.poll(() => page.evaluate(() => !!window.__lab.scene.fog)).toBe(true);
  await page.getByRole('button', { name: 'Ingeniería' }).click();
  await expect.poll(() => page.evaluate(() => !!window.__lab.scene.fog)).toBe(false);
});

test('en un móvil no se desborda y se llega a las fichas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.reload();
  await page.waitForFunction(() => window.__lab);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'Piezas' }).click();
  await page.locator('[data-part="etapa-1"]').click();
  await expect(page.locator('.card')).toBeInViewport();
  await page.getByRole('button', { name: 'Operar' }).click();
  await expect(page.locator('#viento')).toBeVisible();
});

test('cambiar el viento llega hasta la potencia, la curva y las fuerzas dibujadas', async ({ page }) => {
  const before = await sample(page);
  expect(before.electricPower / 1e6).toBeCloseTo(1.67, 1);
  await page.locator('#tiempo').selectOption('5');
  await page.locator('#viento').fill('16');
  await expect(page.getByTestId('estado')).toContainText('Potencia nominal', { timeout: 40000 });
  await expect.poll(async () => (await sample(page)).pitch * (180 / Math.PI), { timeout: 20000 }).toBeGreaterThan(9);
  await expect(page.locator('.plot canvas')).toHaveCount(4);
  // Cada flecha de empuje mide lo que dice la leyenda, 1 m por cada 500 N/m, y nace en la pala doblada.
  await pause(page);
  await expect.poll(() => page.evaluate((shape) => {
    let worst = 0;
    window.__lab.scene.traverse((o) => {
      if (o.userData.forces !== 0) return;
      const { sample, sections } = window.__lab.live.frame!, head = (o.children[1] as import('three').InstancedMesh).instanceMatrix.array;
      sections[0].forEach((s, i) => { worst = Math.max(worst, Math.abs(head[i * 16 + 12] - sample.flap[0] * shape[i] - s.normal / 500)); });
    });
    return worst;
  }, stationRadius.map(flapShape))).toBeLessThan(0.02);
  await panel(page, 'Rotor');
  await expect(page.locator('.plot canvas')).toHaveCount(6, { timeout: 20000 }); // polar, flexión (2) y curva (3)
  await expect(page.getByTestId('punta')).toContainText(' m');
});

test('embalamiento con paso fijo: la protección para y se puede volver a arrancar', async ({ page }) => {
  await page.locator('#tiempo').selectOption('5');
  await page.locator('#viento').fill('16');
  await page.getByRole('button', { name: 'Paso automático' }).click();
  await page.locator('#paso').fill('0');
  await expect(page.getByTestId('estado')).toContainText('Parada de protección', { timeout: 30000 });
  await page.getByRole('button', { name: 'Paso automático' }).click();
  await page.getByRole('button', { name: 'Volver a arrancar' }).click({ timeout: 30000 });
  await expect(page.getByTestId('estado')).not.toContainText('Parada');
});

test('las lecciones aplican condiciones, corrigen y se recorren de principio a fin', async ({ page }) => {
  test.slow(); // recorre todos los pasos
  await panel(page, 'Aprender');
  await page.locator('#leccion').selectOption('1');
  await page.getByRole('button', { name: '10 m/s' }).click();
  await expect(page.locator('#viento')).toHaveValue('10');
  await page.getByLabel('Por 2').check();
  await expect(page.locator('.answer')).toContainText('No es eso');
  await page.getByLabel('Por 8').check();
  await expect(page.locator('.answer')).toContainText('Correcto');
  await page.locator('#leccion').selectOption('0');
  for (const [n, lesson] of LESSONS.entries()) {
    await expect(page.locator('#leccion')).toHaveValue(String(n));
    for (const step of lesson.steps) { await expect(page.locator('.lab h2')).toHaveText(step.title); await expect(page.locator('.lab .values dd').first()).not.toBeEmpty(); await page.getByRole('button', { name: 'Siguiente', exact: true }).click(); }
    await expect(page.locator('.drill')).toHaveCount(2);
    await page.getByRole('button', { name: n < LESSONS.length - 1 ? 'Lección siguiente' : 'Ir a los retos' }).click();
  }
  await expect(page.getByRole('button', { name: 'Empezar' }).first()).toBeVisible();
});

/** Resuelve un ejercicio leyendo su enunciado: prueba todas las combinaciones de datos hasta dar con la que muestra. */
function solve(text: string) {
  for (const e of EXERCISES) {
    const all = Object.entries(e.data).reduce<Record<string, number>[]>((list, [k, vs]) => list.flatMap((d) => vs.map((v) => ({ ...d, [k]: v }))), [{}]);
    const d = all.find((x) => e.text(x) === text);
    if (d) return e.answer(d).toFixed(4).replace('.', ',');
  }
  throw new Error(`Enunciado desconocido: ${text}`);
}

test('completar una lección se guarda, sobrevive a una recarga y se puede borrar', async ({ page }) => {
  await panel(page, 'Aprender');
  for (const step of LESSONS[0].steps) { await page.getByLabel(step.question.options[step.question.answer], { exact: true }).check(); await page.getByRole('button', { name: 'Siguiente', exact: true }).click(); }
  for (const drill of await page.locator('.drill').all()) {
    await drill.locator('input').fill('0'); await drill.getByRole('button', { name: 'Comprobar' }).click(); await expect(drill.locator('.answer')).toContainText('No sale eso');
    await drill.locator('input').fill(solve(await drill.locator('label').innerText())); await drill.getByRole('button', { name: 'Comprobar' }).click(); await expect(drill.locator('.answer')).toContainText('Correcto');
  }
  await expect(page.getByTestId('progreso')).toContainText('1 de 11 lecciones');
  await page.reload(); await page.waitForFunction(() => window.__lab?.live.frame);
  await panel(page, 'Aprender');
  await expect(page.getByTestId('progreso')).toContainText('1 de 11 lecciones');
  await page.getByRole('button', { name: 'Borrar progreso' }).click(); await page.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(page.getByTestId('progreso')).toContainText('0 de 11 lecciones');
});

test('las palas se doblan en la escena lo que calcula el motor', async ({ page }) => {
  const bend = await page.evaluate(async () => {
    const { scene, motion } = window.__lab, blades: import('three').Mesh[] = [];
    scene.traverse((o) => { const m = (o as import('three').Mesh).material as import('three').Material | undefined; if (m?.userData?.bend) blades.push(o as import('three').Mesh); });
    await new Promise((r) => setTimeout(r, 1500));
    const m = blades[0].material as import('three').Material, u = m.userData.bend.value as import('three').Vector2;
    return { count: blades.length, length: u.length(), flap: (motion as unknown as { flap: number[] }).flap };
  });
  expect(bend.count).toBeGreaterThanOrEqual(3);
  expect(Math.min(...bend.flap.map((f) => Math.abs(f - bend.length)))).toBeLessThan(0.1); expect(bend.length).toBeGreaterThan(1);
});

test('vida: espectro, mantenimiento y recorte actúan sobre datos reales', async ({ page }) => {
  await panel(page, 'Vida');
  await page.locator('#tiempo').selectOption('20');
  await expect(page.getByTestId('ritmos')).toContainText('0,34 Hz', { timeout: 60_000 });
  await expect(page.getByTestId('fatiga')).toContainText('MN·m');
  const before = await page.getByTestId('estrategias').innerText();
  await page.locator('#vida').fill('8'); await expect(page.getByTestId('estrategias')).not.toHaveText(before);
  await page.locator('#recorte').fill('0.2');
  await expect.poll(() => page.evaluate(() => window.__lab.lab.getState().inputs.shaving)).toBe(0.2);
  await expect(page.getByTestId('estrategias')).toBeVisible({ timeout: 60_000 }); // la curva se recalcula con el recorte
});

test('la evaluación corrige al entregar y guarda la nota', async ({ page }) => {
  await panel(page, 'Aprender');
  await page.getByRole('button', { name: 'Evaluación', exact: true }).click(); await page.getByRole('button', { name: 'Empezar la evaluación' }).click();
  const items = await page.locator('.exam li').all(); expect(items.length).toBe(11);
  for (const li of items.slice(0, 8)) await li.locator('input').fill(solve(await li.locator('label').innerText()));
  await expect(page.locator('.exam')).toContainText('Faltan 3 respuestas');
  await page.getByRole('button', { name: 'Entregar' }).click();
  await expect(page.locator('.exam > .answer')).toContainText('8 de 11 aciertos. Has aprobado');
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.locator('.lab')).toContainText('Tu mejor resultado: 8 de 11');
});

test('un reto se supera al cumplir sus condiciones en la simulación, no antes', async ({ page }) => {
  await panel(page, 'Aprender');
  await page.getByRole('button', { name: 'Retos', exact: true }).click(); await page.getByRole('button', { name: 'Empezar' }).first().click();
  await expect(page.locator('#viento')).toHaveValue('10'); await expect(page.locator('.goals')).toContainText('Más de 3 MW');
  await page.locator('#tiempo').selectOption('20');
  await page.getByRole('button', { name: 'Arrancar' }).click();
  await expect(page.getByText('Superado.', { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('progreso')).toContainText('1 de 6 retos');
});

test('en claude.ai el progreso va a la zona privada de la persona y no pisa lo ya guardado', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { claude: object; written: [string, { answers: string[] }][] }; w.written = [];
    const snap = (fromCache: boolean, data?: object) => ({ exists: !!data, data: () => data, metadata: { fromCache } });
    const doc = (path: string) => ({
      onSnapshot: (next: (s: object) => void) => { setTimeout(() => next(snap(true)), 50); setTimeout(() => next(snap(false, { answers: ['viento.0'], exam: 6 })), 1500); return () => {}; },
      set: async (d: { answers: string[] }) => { w.written.push([path, d]); },
    });
    w.claude = { use: async (n: string) => (n === 'db' ? { doc } : n === 'user' ? { id: async () => 'u1' } : null) };
  });
  await page.reload(); await page.waitForFunction(() => window.__lab?.live.frame);
  await panel(page, 'Aprender');
  await page.getByLabel('La multiplicadora', { exact: true }).check();
  await expect(page.locator('.foot')).toContainText('se guarda en tu cuenta');
  const written = () => page.evaluate(() => (window as unknown as { written: [string, { answers: string[]; exam: number }][] }).written);
  await expect.poll(async () => (await written()).at(-1)?.[1].answers.toSorted()).toEqual(['turbina.0', 'viento.0']);
  for (const [path, d] of await written()) { expect(path).toBe('data/users/u1/progreso'); expect(d.answers).toContain('viento.0'); expect(d.exam).toBe(6); }
});

test('un ensayo compara dos casos y exporta los datos', async ({ page }) => {
  await panel(page, 'Ensayos');
  await page.getByRole('button', { name: 'Ejecutar ensayo' }).click();
  await expect(page.getByTestId('conclusion')).toContainText('8,00 veces', { timeout: 60000 });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar CSV' }).click();
  const text = await (await import('node:fs/promises')).readFile(await (await download).path(), 'utf8');
  expect(text.trim().split('\r\n').length).toBe(1 + 2 * 901);
});

test('la sección de pala muestra el ángulo de ataque calculado', async ({ page }) => {
  await panel(page, 'Rotor');
  await pause(page);
  const attack = () => page.evaluate(() => (window.__lab.live.frame!.sections[0][12].attack * 180) / Math.PI);
  await expect.poll(async () => (await page.getByTestId('ataque').textContent()) === `${(await attack()).toFixed(1).replace('.', ',')}°`).toBe(true);
});

test('el panel de energía cuadra y el campo gira a la velocidad de sincronismo', async ({ page }) => {
  await panel(page, 'Energía');
  await page.getByRole('button', { name: 'Generador', exact: true }).click();
  await expect(page.getByTestId('deslizamiento')).toContainText('más despacio');
  const s = await sample(page), g = s.generator, l = g.losses;
  expect(Math.abs(g.mechanical - g.gridPower - l.windage - l.statorCopper - l.rotorCopper - l.iron - l.converter)).toBeLessThan(500); // el bus de continua carga o descarga unos vatios
  expect(await page.evaluate(() => { let v = false; window.__lab.scene.traverse((o) => { if (o.userData.field) v = o.visible; }); return v; })).toBe(true);
  await page.locator('#tiempo').selectOption('5');
  await page.locator('#viento').fill('14');
  await expect(page.getByTestId('deslizamiento')).toContainText('más rápido', { timeout: 40000 });
  await expect(page.getByTestId('red')).toHaveText(/^(4,9|5,0)/, { timeout: 40000 });
});

test('el panel de red sigue la consigna de reactiva y muestra la conexión', async ({ page }) => {
  await panel(page, 'Red');
  await expect(page.getByTestId('red-estado')).toContainText('Conectado');
  await page.locator('#reactiva').fill('1.5');
  await expect(page.getByTestId('q')).toHaveText('1,50 Mvar');
  await expect(page.locator('.plot canvas')).toHaveCount(4);
  await page.locator('#tiempo').selectOption('5');
  await page.locator('#viento').fill('13');
  await page.locator('#reactiva').fill('2');
  await expect(page.getByTestId('limite')).toBeVisible({ timeout: 40000 });
  await page.locator('#viento').fill('1');
  await expect(page.getByTestId('red-estado')).toContainText('Desconectado', { timeout: 60000 });
  await page.locator('#viento').fill('8');
  await expect(page.getByTestId('red-estado')).toContainText('Conectado', { timeout: 60000 });
});

test('se para, se arranca, y la emergencia queda enclavada', async ({ page }) => {
  await panel(page, 'Control');
  await page.locator('#tiempo').selectOption('5');
  await page.getByRole('button', { name: 'Parar', exact: true }).click();
  await expect(page.getByTestId('estado')).toContainText('Lista para arrancar', { timeout: 60000 });
  await page.getByRole('button', { name: 'Arrancar', exact: true }).click();
  await expect(page.getByTestId('estado')).toContainText('Carga parcial', { timeout: 60000 });
  await page.getByRole('button', { name: 'Parada de emergencia' }).click();
  await expect(page.getByTestId('estado')).toContainText('freno mecánico');
  await page.getByRole('button', { name: 'Volver a arrancar' }).click({ timeout: 60000 });
  await expect(page.getByTestId('estado')).toContainText('Arrancando');
});

test('el ajuste del controlador llega al motor y se puede deshacer', async ({ page }) => {
  await panel(page, 'Control');
  await page.locator('#viento').fill('16');
  await page.locator('#ki').fill('8');
  await page.locator('#tiempo').selectOption('5');
  await expect.poll(async () => (await sample(page)).pitch, { timeout: 40000 }).toBeGreaterThan(0.1);
  await page.getByRole('button', { name: 'Lanzar ráfaga' }).click();
  await expect.poll(async () => Math.abs((await sample(page)).omega * (30 / Math.PI) - 12.1), { timeout: 40000 }).toBeGreaterThan(0.6);
  await page.getByRole('button', { name: 'Volver a los valores de NREL' }).click();
  await expect(page.locator('#ki')).toHaveValue('1');
});

test('la sala de control avisa, registra y deja diagnosticar una avería oculta', async ({ page }) => {
  await page.getByRole('button', { name: 'Sala de control' }).click();
  await expect(page.getByTestId('avisos')).toHaveText('Ninguno.');
  await expect(page.getByTestId('sala-potencia')).toContainText('MW');
  await page.getByRole('button', { name: 'Pérdida de la red' }).click();
  await expect(page.getByTestId('estado')).toContainText('Se perdió la tensión de la red');
  await expect(page.getByTestId('registro')).toContainText('Parada. Se perdió la tensión de la red.');
  await page.getByRole('button', { name: 'Reparar' }).click();
  await page.getByRole('button', { name: 'Avería oculta' }).click();
  const real = await page.evaluate(() => window.__lab.lab.getState().inputs.fault);
  const names = { veleta: 'Veleta desviada', multiplicadora: 'Refrigeración de la multiplicadora', generador: 'Refrigeración del generador', pala: 'Accionamiento de una pala' } as Record<string, string>;
  const wrong = Object.keys(names).find((f) => f !== real)!;
  await page.getByRole('button', { name: names[wrong] }).click();
  await expect(page.getByText('No es esa.')).toBeVisible();
  await page.getByRole('button', { name: names[real!] }).click();
  await expect(page.getByText('Correcto: esa era la avería.')).toBeVisible();
});

test('la turbulencia mueve el viento y la sala cabe en un móvil', async ({ page }) => {
  await page.locator('#turbulencia').fill('0.16');
  await page.locator('#tiempo').selectOption('5');
  const speeds = new Set<string>();
  await expect.poll(async () => speeds.add((await sample(page)).wind.toFixed(1)).size, { timeout: 40000 }).toBeGreaterThan(4);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole('button', { name: 'Sala de control' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.getByRole('heading', { name: 'Avisos activos' })).toBeVisible();
});
