import { useState } from 'react';
import { LESSON } from '../../content/lesson';
import { setClock, setInputs, useLab } from '../lab';

export function LessonPanel() {
  const [i, setI] = useState(0), [answers, setAnswers] = useState<Record<number, number>>({});
  const sample = useLab((s) => s.frame?.sample), wind = useLab((s) => s.inputs.wind);
  const step = LESSON.steps[i], given = answers[i], right = given === step.question.answer;
  return (
    <>
      <p className="soft">Lección 1 · {LESSON.title} · paso {i + 1} de {LESSON.steps.length}</p>
      <h2>{step.title}</h2>
      {step.text.map((t) => <p key={t}>{t}</p>)}
      {step.equation && <><div className="equation" dangerouslySetInnerHTML={{ __html: step.equation.math }} /><p className="help">{step.equation.symbols}</p></>}
      <h3>Pruébalo con viento de</h3>
      <div className="toggles">{step.conditions.map((c) => <button key={c.label} className="toggle" aria-pressed={wind === c.inputs.wind} onClick={() => { setInputs(c.inputs); setClock({ running: true }); }}>{c.label}</button>)}</div>
      {sample && <dl className="values">{step.readings(sample).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <fieldset className="question">
        <legend>{step.question.text}</legend>
        {step.question.options.map((o, k) => (
          <label key={o}><input type="radio" name={`p${i}`} checked={given === k} onChange={() => setAnswers({ ...answers, [i]: k })} />{o}</label>
        ))}
      </fieldset>
      {given !== undefined && <p className={`answer ${right ? 'ok' : ''}`} role="status"><b>{right ? 'Correcto.' : 'No es eso.'}</b> {right ? step.question.why : 'Vuelve a mirar los valores mientras cambias el viento y prueba otra respuesta.'}</p>}
      <div className="toggles steps">
        <button className="toggle" disabled={i === 0} onClick={() => setI(i - 1)}>Anterior</button>
        {i < LESSON.steps.length - 1
          ? <button className="toggle" onClick={() => setI(i + 1)}>Siguiente</button>
          : <button className="toggle" onClick={() => useLab.setState({ panel: 'ensayos' })}>Ir a los ensayos</button>}
      </div>
    </>
  );
}
