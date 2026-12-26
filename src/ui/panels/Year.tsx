import { useMemo } from 'react';
import { annual } from '../../engine/annual';
import { CONTROL } from '../../model/turbine';
import { nf } from '../format';
import { useLab } from '../lab';
import { BLUE, Plot } from '../Plot';
import { Slider } from '../Slider';

export function Year() {
  const curve = useLab((s) => s.curve), site = useLab((s) => s.site);
  const set = (p: Partial<typeof site>) => useLab.setState({ site: { ...site, ...p } });
  const a = useMemo(() => curve && annual(curve, site, CONTROL.ratedPower), [curve, site]);
  return (
    <>
      <p>Combina la curva de potencia de esta turbina con las horas que sopla cada viento en un lugar. No depende del viento que haya ahora en la escena.</p>
      <Slider id="medio" label="Viento medio anual" min={4} max={11} step={0.1} value={site.mean} unit="m/s" digits={1} onChange={(mean) => set({ mean })} />
      <Slider id="forma" label="Regularidad del viento, k" min={1.2} max={3.5} step={0.1} value={site.shape} unit="" digits={1} onChange={(shape) => set({ shape })} />
      <Slider id="mermas" label="Pérdidas por estelas, paradas y cables" min={0} max={0.3} step={0.01} value={site.losses} unit="" text={`${nf(site.losses * 100)} %`} onChange={(losses) => set({ losses })} />
      {!a ? <p>Calculando la curva de potencia…</p> : (
        <>
          <dl className="values" data-testid="anual">
            <div><dt>Energía neta de un año</dt><dd>{nf(a.net / 3.6e12, 1)} GWh</dd></div>
            <div><dt>Factor de capacidad</dt><dd>{nf(a.capacity * 100, 1)} %</dd></div>
          </dl>
          <Plot title="Horas al año con cada viento" unit="h" digits={0} rest="en total, 8.766 h" height={120} x={a.bins.map((b) => b.wind)} xUnit="m/s" xDigits={1} xRange={[0, 30]} yRange={[0, 1600]} sync="anual" series={[{ name: 'Horas', color: BLUE, values: a.bins.map((b) => b.hours) }]} />
          <Plot title="Energía bruta que aporta cada viento" unit="GWh" digits={2} rest={`en total, ${nf(a.gross / 3.6e12, 1)} GWh`} height={120} x={a.bins.map((b) => b.wind)} xUnit="m/s" xDigits={1} xRange={[0, 30]} yRange={[0, 3]} sync="anual" series={[{ name: 'Energía', color: BLUE, values: a.bins.map((b) => b.energy / 3.6e12) }]} />
          <p className="help">Eje horizontal: viento a la altura del buje, en tramos de 1 m/s. El viento se reparte según la distribución de Weibull. Las pérdidas son un porcentaje que eliges tú, no un cálculo.</p>
        </>
      )}
    </>
  );
}
