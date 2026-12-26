import { useEffect, useMemo, useRef, useState } from 'react';
import { CHALLENGES, type Challenge, type Goal } from '../../content/challenges';
import { draw, EXERCISES, grade, type Problem } from '../../content/exercises';
import { LESSONS, type Lesson, type Step } from '../../content/lessons';
import { annual } from '../../engine/annual';
import { CONTROL, LIMITS } from '../../model/turbine';
import { abandon, begin, test, useAttempt } from '../challenge';
import { nf } from '../format';
import { command, setClock, setInputs, useLab } from '../lab';
import { clearProgress, record, recordExam, useProgress, type Saved } from '../progress';
import { Slider } from '../Slider';
import { useStore } from '../store';

const PASS = 8;
const exercisesOf = (l: Lesson) => EXERCISES.filter((e) => e.lesson === l.id);
const lessonDone = (l: Lesson, p: Saved) => l.steps.every((_, i) => p.answers.includes(`${l.id}.${i}`)) && exercisesOf(l).every((e) => p.exercises.includes(e.id));
const show = (p: Problem) => `${nf(p.exercise.answer(p.d), p.exercise.digits)} ${p.exercise.unit}`.trim();

type Tab = 'lecciones' | 'retos' | 'evaluacion';
/** Se conserva al cambiar de panel: muchos pasos piden mirar en otro. */
const place = { tab: 'lecciones' as Tab, lesson: 0, step: 0, exam: null as Exam | null };

export function Learn() {
  const [tab, setTab] = useState(place.tab), p = useProgress();
  const open = (t: Tab) => { place.tab = t; setTab(t); };
  const done = LESSONS.filter((l) => lessonDone(l, p)).length;
  return (
    <>
      <div className="segmented sections" role="group" aria-label="Aprender">
        {([['lecciones', 'Lecciones'], ['retos', 'Retos'], ['evaluacion', 'Evaluación']] as const).map(([id, name]) => <button key={id} aria-pressed={tab === id} onClick={() => open(id)}>{name}</button>)}
      </div>
      <p className="soft" data-testid="progreso">Superado: {done} de {LESSONS.length} lecciones y {CHALLENGES.filter((c) => challengeDone(c, p)).length} de {CHALLENGES.length} retos.</p>
      {tab === 'lecciones' ? <Lessons onChallenges={() => open('retos')} /> : tab === 'retos' ? <Challenges /> : <Evaluation />}
      <Footer />
    </>
  );
}

function Footer() {
  const p = useProgress(), [asking, setAsking] = useState(false);
  const some = p.answers.length + p.exercises.length + p.challenges.length + p.faults.length + p.exam > 0;
  return (
    <div className="foot help">
      <span>{{ buscando: 'Buscando tu progreso…', cuenta: 'Tu progreso se guarda en tu cuenta y solo lo ves tú.', navegador: 'Tu progreso se guarda en este navegador.', ninguno: 'Aquí no se puede guardar el progreso: se perderá al cerrar la página.' }[p.place]}</span>
      {some && p.place !== 'buscando' && (asking
        ? <span className="toggles">¿Borrar todo tu progreso? <button className="toggle" onClick={() => { clearProgress(); setAsking(false); }}>Sí, borrar</button><button className="toggle" onClick={() => setAsking(false)}>No</button></span>
        : <button className="toggle plain" onClick={() => setAsking(true)}>Borrar progreso</button>)}
    </div>
  );
}

function Lessons({ onChallenges }: { onChallenges: () => void }) {
  const [n, setN] = useState(place.lesson), [i, setI] = useState(place.step), p = useProgress();
  const lesson = LESSONS[n], practice = i === lesson.steps.length, key = `${lesson.id}.${i}`, top = useRef<HTMLLabelElement>(null);
  const go = (l: number, s: number) => { place.lesson = l; place.step = s; setN(l); setI(s); };
  useEffect(() => { top.current?.parentElement?.scrollTo(0, 0); }, [key]); // cada paso empieza por el principio
  return (
    <>
      <label ref={top} className="choose" htmlFor="leccion">Lección
        <select id="leccion" value={n} onChange={(e) => go(+e.target.value, 0)}>{LESSONS.map((l, k) => <option key={l.id} value={k}>{k + 1}. {l.title}{lessonDone(l, p) ? ' ✓' : ''}</option>)}</select>
      </label>
      <p className="soft">Paso {i + 1} de {lesson.steps.length + 1}</p>
      {practice ? <Practice key={lesson.id} lesson={lesson} /> : <StepView key={key} id={key} step={lesson.steps[i]} />}
      <div className="toggles steps">
        <button className="toggle" disabled={i === 0} onClick={() => go(n, i - 1)}>Anterior</button>
        {!practice ? <button className="toggle" onClick={() => go(n, i + 1)}>Siguiente</button>
          : n < LESSONS.length - 1 ? <button className="toggle" onClick={() => go(n + 1, 0)}>Lección siguiente</button>
          : <button className="toggle" onClick={onChallenges}>Ir a los retos</button>}
      </div>
    </>
  );
}

function StepView({ step, id }: { step: Step; id: string }) {
  const known = useProgress((s) => s.answers.includes(id)), [picked, setPicked] = useState<number>();
  const frame = useLab((s) => s.frame), inputs = useLab((s) => s.inputs), curve = useLab((s) => s.curve), site = useLab((s) => s.site), view = useStore((s) => s.view.name);
  const year = useMemo(() => curve && annual(curve, site, CONTROL.ratedPower), [curve, site]);
  const { question } = step, given = picked ?? (known ? question.answer : undefined), right = given === question.answer;
  const matches = (now: object, wanted: object = {}) => Object.entries(wanted).every(([k, v]) => now[k as keyof typeof now] === v);
  const apply = (c: Step['conditions'][number]) => {
    if (c.site) useLab.setState({ site: { ...site, ...c.site } });
    if (c.inputs) { setInputs(c.inputs); command('rearm'); setClock({ running: true }); }
  };
  return (
    <>
      <h2>{step.title}</h2>
      {step.text.map((t) => <p key={t}>{t}</p>)}
      {step.views && <div className="toggles" aria-label="Vistas de la escena">{step.views.map(([v, name]) => <button key={v} className="toggle" aria-pressed={view === v} onClick={() => useStore.getState().goTo(v)}>{name}</button>)}</div>}
      {step.equation && <><div className="equation" dangerouslySetInnerHTML={{ __html: step.equation.math }} /><p className="help">{step.equation.symbols}</p></>}
      <h3>{step.prompt ?? 'Pruébalo con viento de'}</h3>
      <div className="toggles">{step.conditions.map((c) => <button key={c.label} className="toggle" aria-pressed={matches(inputs, c.inputs) && matches(site, c.site)} onClick={() => apply(c)}>{c.label}</button>)}</div>
      {frame && <dl className="values">{step.readings(frame.sample, { sections: frame.sections, annual: year }).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <fieldset className="question">
        <legend>{question.text}</legend>
        {question.options.map((o, k) => <label key={o}><input type="radio" name={id} checked={given === k} onChange={() => { setPicked(k); if (k === question.answer) record('answers', id); }} />{o}</label>)}
      </fieldset>
      {given !== undefined && <p className={`answer ${right ? 'ok' : ''}`} role="status"><b>{right ? 'Correcto.' : 'No es eso.'}</b> {right ? question.why : 'Vuelve a mirar los valores mientras cambias las condiciones y prueba otra respuesta.'}</p>}
    </>
  );
}

/** Campo para una respuesta numérica con su unidad. */
function Field({ id, problem, value, disabled, onChange }: { id: string; problem: Problem; value: string; disabled?: boolean; onChange: (v: string) => void }) {
  return <span className="number"><input id={id} inputMode="text" autoComplete="off" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />{problem.exercise.unit && <span>{problem.exercise.unit}</span>}</span>;
}

function Practice({ lesson }: { lesson: Lesson }) {
  return (
    <>
      <h2>Practica con números</h2>
      <p>Calcula cada resultado a mano o con calculadora. Se admite un 2 % de diferencia y puedes repetirlos con otros datos.</p>
      {exercisesOf(lesson).map((e) => <Drill key={e.id} first={draw(e)} />)}
    </>
  );
}
function Drill({ first }: { first: Problem }) {
  const [problem, setProblem] = useState(first), [text, setText] = useState(''), [verdict, setVerdict] = useState<boolean | null>(null), [open, setOpen] = useState(false);
  const { exercise, d } = problem, known = useProgress((s) => s.exercises.includes(exercise.id));
  const check = () => { const ok = grade(problem, text); setVerdict(ok); if (ok && !open) record('exercises', exercise.id); };
  const again = () => { setProblem(draw(exercise, d)); setText(''); setVerdict(null); setOpen(false); };
  return (
    <form className="drill" data-exercise={exercise.id} onSubmit={(e) => { e.preventDefault(); check(); }}>
      <label htmlFor={`n-${exercise.id}`}>{exercise.text(d)}</label>
      <div className="toggles">
        <Field id={`n-${exercise.id}`} problem={problem} value={text} onChange={(v) => { setText(v); setVerdict(null); }} />
        <button className="toggle" disabled={!text.trim()}>Comprobar</button>
        <button type="button" className="toggle plain" onClick={again}>Otros datos</button>
      </div>
      {verdict !== null && <p className={`answer ${verdict ? 'ok' : ''}`} role="status">{verdict ? <><b>Correcto.</b> {exercise.solution(d)} = {show(problem)}</> : <><b>No sale eso.</b> {exercise.hint}</>}</p>}
      {verdict === false && !open && <button type="button" className="toggle plain" onClick={() => setOpen(true)}>Ver la solución</button>}
      {open && verdict !== true && <p className="help">{exercise.solution(d)} = {show(problem)}. Para que cuente, resuélvelo con otros datos.</p>}
      {known && verdict === null && <p className="help">Ya lo has resuelto.</p>}
    </form>
  );
}

const challengeDone = (c: Challenge, p: Saved) => (c.kind === 'sala' ? p.faults.length >= c.count : p.challenges.includes(c.id));
const Goals = ({ goals }: { goals: Goal[] }) => <ul className="goals">{goals.map((g) => <li key={g.label} className={g.ok ? 'ok' : ''}><span>{g.ok ? '✓' : '○'} {g.label}</span><b>{g.value}</b></li>)}</ul>;

function Challenges() {
  const p = useProgress(), a = useAttempt(), sample = useLab((s) => s.frame?.sample), inputs = useLab((s) => s.inputs);
  const c = CHALLENGES.find((x) => x.id === a.id), [hint, setHint] = useState(false);
  if (!c || c.kind === 'sala') return (
    <ol className="challenges">
      {CHALLENGES.map((x) => (
        <li key={x.id}>
          <h2>{x.title}{challengeDone(x, p) && <em> Superado</em>}</h2>
          {x.text.map((t) => <p key={t}>{t}</p>)}
          {x.kind === 'sala' && <><p className="soft">Llevas {Math.min(x.count, p.faults.length)} de {x.count}.</p><p className="help">{challengeDone(x, p) ? x.done : x.hint}</p></>}
          {x.kind === 'sala' ? <button className="toggle" onClick={() => { setInputs({ fault: null }); useStore.getState().set({ room: true, selected: null }); }}>Ir a la sala de control</button>
            : <button className="toggle" onClick={() => { setHint(false); begin(x); }}>{challengeDone(x, p) ? 'Repetir' : 'Empezar'}</button>}
        </li>
      ))}
    </ol>
  );
  const goals = c.kind === 'vivo' ? sample && c.goals(sample, inputs) : a.result;
  return (
    <>
      <h2>{c.title}</h2>
      {c.text.map((t) => <p key={t}>{t}</p>)}
      {c.kind === 'ensayo' && (['kp', 'ki', 'kd'] as const).map((k) => (
        <Slider key={k} id={`reto-${k}`} label={{ kp: 'Parte proporcional, Kp', ki: 'Parte integral, Ki', kd: 'Parte derivada, Kd' }[k]} min={LIMITS[k].min} max={LIMITS[k].max} step={k === 'kd' ? 0.005 : 0.1} value={inputs[k]}
          unit={k === 'kd' ? 's²' : '× NREL'} digits={k === 'kd' ? 3 : 1} disabled={a.progress !== null} onChange={(v) => { setInputs({ [k]: v }); useAttempt.setState({ result: null, solved: false }); }} />
      ))}
      {goals && <Goals goals={goals} />}
      {c.kind === 'vivo' && !a.solved && <div className="hold"><span>Seguidos cumpliéndolo todo</span><b>{nf(a.held)} de {c.hold} s</b><div className="bar"><i style={{ width: `${(100 * a.held) / c.hold}%` }} /></div></div>}
      {c.kind === 'ensayo' && <button className="toggle primary" disabled={a.progress !== null} onClick={() => void test(c)}>{a.progress === null ? 'Comprobar mi ajuste' : `Calculando, ${nf(a.progress * 100)} %`}</button>}
      {a.solved && <p className="answer ok" role="status"><b>Superado.</b> {c.done}</p>}
      {!a.solved && hint && <p className="help">{c.hint}</p>}
      <div className="toggles">
        {!a.solved && !hint && <button className="toggle" onClick={() => setHint(true)}>Ver una pista</button>}
        {!a.solved && c.kind === 'vivo' && <button className="toggle" onClick={() => begin(c)}>Volver a empezar</button>}
        <button className="toggle" onClick={abandon}>Todos los retos</button>
      </div>
    </>
  );
}

interface Exam { problems: Problem[]; texts: string[]; marks: boolean[] | null }
const newExam = (): Exam => ({ problems: LESSONS.map((l) => { const e = exercisesOf(l); return draw(e[Math.floor(Math.random() * e.length)]); }), texts: LESSONS.map(() => ''), marks: null });
function Evaluation() {
  const [exam, setState] = useState(place.exam), best = useProgress((s) => s.exam);
  const set = (e: Exam | null) => { place.exam = e; setState(e); };
  if (!exam) return (
    <>
      <h2>Evaluación</h2>
      <p>Once problemas con datos al azar, uno de cada lección. Se corrigen todos juntos al final y no hay pistas. Apruebas con {PASS} aciertos.</p>
      {best > 0 && <p>Tu mejor resultado: <b>{best} de {LESSONS.length}</b>{best >= PASS ? ', aprobado' : ''}.</p>}
      <button className="toggle primary" onClick={() => set(newExam())}>Empezar la evaluación</button>
    </>
  );
  const { problems, texts, marks } = exam, score = marks?.filter(Boolean).length ?? 0, empty = texts.filter((t) => !t.trim()).length;
  return (
    <form className="exam" onSubmit={(e) => { e.preventDefault(); const m = problems.map((p, i) => grade(p, texts[i])); set({ ...exam, marks: m }); recordExam(m.filter(Boolean).length); }}>
      <h2>Evaluación</h2>
      {marks && <p className={`answer ${score >= PASS ? 'ok' : ''}`} role="status"><b>{score} de {problems.length} aciertos.</b> {score >= PASS ? 'Has aprobado.' : 'Repasa las lecciones de los problemas fallados y vuelve a intentarlo.'}</p>}
      <ol>
        {problems.map((p, i) => (
          <li key={p.exercise.id} data-exercise={p.exercise.id}>
            <label htmlFor={`e-${i}`}>{p.exercise.text(p.d)}</label>
            <Field id={`e-${i}`} problem={p} value={texts[i]} disabled={!!marks} onChange={(v) => set({ ...exam, texts: texts.map((t, k) => (k === i ? v : t)) })} />
            {marks && <p className="help"><b>{marks[i] ? 'Correcto.' : 'Incorrecto.'}</b> {p.exercise.solution(p.d)} = {show(p)}{!marks[i] && `. Lección ${i + 1}, ${LESSONS[i].title}`}</p>}
          </li>
        ))}
      </ol>
      {marks ? <button type="button" className="toggle primary" onClick={() => set(newExam())}>Hacer otra distinta</button>
        : <><button className="toggle primary">Entregar</button>{empty > 0 && <p className="help">{empty === 1 ? 'Falta 1 respuesta. Contará' : `Faltan ${empty} respuestas. Contarán`} como fallo.</p>}</>}
      {marks && <button type="button" className="toggle plain" onClick={() => set(null)}>Salir</button>}
    </form>
  );
}
