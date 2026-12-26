import { nf } from './format';

export function Slider({ id, label, value, min, max, step, unit, digits = 0, disabled, text, onChange }: {
  id: string; label: string; value: number; min: number; max: number; step: number; unit: string; digits?: number; disabled?: boolean;
  /** Sustituye al número cuando el valor del control no es la magnitud. */
  text?: string; onChange: (v: number) => void;
}) {
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label><output htmlFor={id}>{text ?? `${nf(value, digits)} ${unit}`}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(+e.target.value)} />
    </div>
  );
}
