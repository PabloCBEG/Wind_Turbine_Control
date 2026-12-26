import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { nf } from './format';

export const BLUE = '#257de0', ORANGE = '#f47230';
const INK = '#52646d', GRID = '#e1e7ea', FONT = "12px 'IBM Plex Sans', sans-serif";

export interface Series { name: string; color: string; dash?: boolean; values: (number | null)[] }
interface Props {
  title: string; unit: string; digits?: number; xUnit: string; xDigits?: number; x: number[]; series: Series[];
  xRange?: [number, number]; yRange: [number, number]; height?: number;
  /** Punto de funcionamiento actual, en las unidades del gráfico. */
  point?: [number, number] | null;
  /** Texto junto al título mientras no hay cursor, si el último dato no dice nada útil. */
  rest?: string;
  /** Gráficos con la misma clave comparten el cursor. */
  sync?: string;
}

/** Gráfico de líneas. Los valores del título siguen al cursor; sin cursor muestran el último dato. */
export function Plot(p: Props) {
  const host = useRef<HTMLDivElement>(null), out = useRef<HTMLSpanElement>(null), plot = useRef<uPlot | null>(null), props = useRef(p);
  props.current = p;

  const describe = (i: number | null | undefined) => {
    const { x, series, unit, digits = 1, xUnit, xDigits = 0, point } = props.current;
    if (!out.current) return;
    if (i == null && props.current.rest !== undefined) { out.current.textContent = props.current.rest; return; }
    const at = i ?? null, k = at ?? x.length - 1;
    const values = at === null && point ? nf(point[1], digits) : series.filter((s) => s.values[k] != null).map((s) => (series.length > 1 ? `${s.name} ` : '') + nf(s.values[k]!, digits)).join(' · ');
    out.current.textContent = values ? `${values}${unit ? ` ${unit}` : ''}${at !== null ? ` a ${nf(x[k], xDigits)} ${xUnit}` : ''}` : '';
  };

  useEffect(() => {
    const el = host.current!, axis = { stroke: INK, font: FONT, grid: { stroke: GRID, width: 1 }, ticks: { show: false } };
    const u = new uPlot({
      width: el.clientWidth || 300, height: props.current.height ?? 96, legend: { show: false }, padding: [8, 16, 0, 0],
      cursor: { y: false, drag: { x: false, y: false }, points: { size: 8 }, ...(p.sync && { sync: { key: p.sync } }) },
      scales: { x: { time: false, range: (_, a, b) => props.current.xRange ?? [a, b] }, y: { range: () => props.current.yRange } },
      axes: [
        { ...axis, size: 22, gap: 2, values: (_, v) => v.map((t) => nf(t, v.some((q) => q % 1) ? 2 : 0)) },
        { ...axis, size: 34, gap: 4, space: 26, values: (_, v) => v.map((t) => nf(t, v.some((q) => q % 1) ? 1 : 0)) },
      ],
      series: [{}, ...p.series.map((s) => ({ stroke: s.color, width: 2, points: { show: false }, ...(s.dash && { dash: [6, 4], width: 1.5 }) }))],
      hooks: {
        setCursor: [(c) => describe(c.cursor.idx)],
        draw: [(c) => {
          const q = props.current.point; if (!q) return;
          const g = c.ctx, r = devicePixelRatio, X = c.valToPos(q[0], 'x', true), Y = c.valToPos(q[1], 'y', true);
          g.save(); g.beginPath(); g.arc(X, Y, 5.5 * r, 0, 7); g.fillStyle = '#18262d'; g.fill(); g.lineWidth = 2 * r; g.strokeStyle = '#fff'; g.stroke(); g.restore();
        }],
      },
    }, [p.x, ...p.series.map((s) => s.values)] as uPlot.AlignedData, el);
    plot.current = u;
    const fit = new ResizeObserver(() => { if (el.clientWidth) u.setSize({ width: el.clientWidth, height: props.current.height ?? 96 }); });
    fit.observe(el);
    return () => { fit.disconnect(); u.destroy(); };
  }, [p.series.map((s) => s.name + s.color).join(), p.sync]);

  useEffect(() => {
    const u = plot.current; if (!u) return;
    u.setData([p.x, ...p.series.map((s) => s.values)] as uPlot.AlignedData);
    describe(u.cursor.idx);
  });

  return (
    <figure className="plot">
      <figcaption><b>{p.title}</b><span ref={out} /></figcaption>
      <div ref={host} role="img" aria-label={`${p.title}, ${p.unit}, frente a ${p.xUnit}`} />
      {p.series.length > 1 && <ul className="key">{p.series.map((s) => <li key={s.name}><i style={{ background: s.color }} />{s.name}</li>)}</ul>}
    </figure>
  );
}
