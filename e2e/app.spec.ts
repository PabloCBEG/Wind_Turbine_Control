import { expect, test, type Page } from '@playwright/test';
import { PARTS } from '../src/content/parts';

type Lab = {
  scene: import('three').Scene; camera: import('three').Camera; motion: { azimuth: number };
  store: { getState: () => Record<string, unknown> & { set: (p: object) => void } };
};
declare global { interface Window { __lab: Lab } }

const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = []; errors.set(page, list);
  page.on('pageerror', (e) => list.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') list.push(m.text()); });
  await page.goto('/');
  await page.waitForFunction(() => window.__lab?.scene.children.length > 3);
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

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
const setState = (page: Page, p: object) => page.evaluate((s) => window.__lab.store.getState().set(s), p);

test('todos los componentes se dibujan, se seleccionan y abren su ficha', async ({ page }) => {
  for (const p of PARTS) {
    await page.locator(`[data-part="${p.id}"]`).click();
    await expect(page.locator('.card h2')).toHaveText(p.name);
    expect((await drawn(page, p.id)).n, p.id).toBeGreaterThan(0);
  }
});

test('lo dibujado mide lo que dicen los datos de NREL', async ({ page }) => {
  await setState(page, { running: false });
  await page.evaluate(() => { window.__lab.motion.azimuth = 0; });
  await page.waitForTimeout(400);
  const blades = await drawn(page, 'palas'), tower = await drawn(page, 'torre');
  // Pala vertical arriba: la conicidad (2,5° a barlovento) y la inclinación (5°) se restan; abajo se suman y alejan la punta de la torre.
  expect(Math.abs(blades.hi[1] - (90 + 63 * Math.cos((2.5 * Math.PI) / 180)))).toBeLessThan(0.3);
  expect(Math.abs(tower.hi[1] / 87.6 - 1)).toBeLessThan(0.01);
  // Holgura entre la punta inferior y la torre.
  expect(blades.hi[0]).toBeLessThan(-1.9);
});

test('un clic sobre la escena selecciona la pieza visible', async ({ page }) => {
  await setState(page, { running: false });
  await page.getByRole('button', { name: 'Generador', exact: true }).click();
  await page.waitForTimeout(2500);
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.card h2')).toHaveText('Estátor');
});

test('el generador gira 97 veces más rápido que el rotor', async ({ page }) => {
  await page.getByRole('button', { name: 'Nominal' }).click();
  await expect(page.getByTestId('gen-rpm')).toHaveText('1174 rpm');
  const turn = () => page.evaluate(() => {
    let a = 0, b = 0;
    window.__lab.scene.traverse((o) => { if (o.userData.part === 'buje') a = o.parent!.parent!.rotation.x; if (o.userData.part === 'rotor-generador') b = o.parent!.parent!.rotation.x; });
    return [a, b];
  });
  const [a0, b0] = await turn(); await page.waitForTimeout(700); const [a1, b1] = await turn();
  expect(a1).toBeGreaterThan(a0);
  expect((b1 - b0) / (a1 - a0)).toBeCloseTo(-97, 6);
});

test('despiece, corte, ocultar, paso y orientación actúan sobre la geometría', async ({ page }) => {
  await setState(page, { running: false });
  await page.waitForTimeout(200);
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
  await page.locator('#paso').fill('90');
  await expect.poll(leadingEdge).toBeLessThan(flat - 1);
  await page.locator('#orientacion').fill('90'); // mirando de norte a este: el buje pasa de −X a −Z
  await expect.poll(async () => (await drawn(page, 'buje')).hi[2]).toBeLessThan(-2);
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
  await page.getByRole('button', { name: 'Mover' }).click();
  await expect(page.locator('#rpm')).toBeVisible();
});
