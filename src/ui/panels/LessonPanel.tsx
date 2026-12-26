import { useEffect, useRef, useState } from 'react';
import { LESSONS } from '../../content/lessons';
import { command, setClock, setInputs, useLab } from '../lab';

export function LessonPanel() {
  const [n, setN] = useState(0), [i, setI] = useState(0), [answers, setAnswers] = useState<Record<string, number>>({});
  const lesson = LESSONS[n], key = `${n}.${i}`;
  const sample = useLab((s) => s.frame?.sample), inputs = useLab((s) => s.inputs);
  const step = lesson.steps[i], given = answers[key], right = given === step.question.answer;
  const top = useRef<HTMLLabelElement>(null);
  useEffect(() => { top.current?.parentElement?.scrollTo(0, 0); }, [key]); // cada paso empieza por el principio
  return (
    <>
      <label ref={top} className="choose" htmlFor="leccion">Lección
        <select id="leccion" value={n} onChange={(e) => { setN(+e.target.value); setI(0); }}>{LESSONS.map((l, k) => <option key={l.title} value={k}>{k + 1}. {l.title}</option>)}</select>
      </label>
      <p className="soft">Paso {i + 1} de {lesson.steps.length}</p>
      <h2>{step.title}</h2>
      {step.text.map((t) => <p key={t}>{t}</p>)}
      {step.equation && <><div className="equation" dangerouslySetInnerHTML={{ __html: step.equation.math }} /><p className="help">{step.equation.symbols}</p></>}
      <h3>{step.prompt ?? 'Pruébalo con viento de'}</h3>
      <div className="toggles">{step.conditions.map((c) => <button key={c.label} className="toggle" aria-pressed={Object.entries(c.inputs).every(([k, v]) => inputs[k as keyof typeof inputs] === v)} onClick={() => { setInputs(c.inputs); command('rearm'); setClock({ running: true }); }}>{c.label}</button>)}</div>
      {sample && <dl className="values">{step.readings(sample).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <fieldset className="question">
        <legend>{step.question.text}</legend>
        {step.question.options.map((o, k) => (
          <label key={o}><input type="radio" name={key} checked={given === k} onChange={() => setAnswers({ ...answers, [key]: k })} />{o}</label>
        ))}
      </fieldset>
      {given !== undefined && <p className={`answer ${right ? 'ok' : ''}`} role="status"><b>{right ? 'Correcto.' : 'No es eso.'}</b> {right ? step.question.why : 'Vuelve a mirar los valores mientras cambias el viento y prueba otra respuesta.'}</p>}
      <div className="toggles steps">
        <button className="toggle" disabled={i === 0} onClick={() => setI(i - 1)}>Anterior</button>
        {i < lesson.steps.length - 1
          ? <button className="toggle" onClick={() => setI(i + 1)}>Siguiente</button>
          : n < LESSONS.length - 1 ? <button className="toggle" onClick={() => { setN(n + 1); setI(0); }}>Lección siguiente</button>
          : <button className="toggle" onClick={() => useLab.setState({ panel: 'ensayos' })}>Ir a los ensayos</button>}
      </div>
    </>
  );
}
