import { useEffect, useId, useState } from 'react';
import { ArrowUpRight, Check, Loader2, RotateCcw, X } from './icons';
import { useI18n } from './i18n';
import './practice.css';

export type Lesson = { id: string; title: string; section: string; author: string; start_page: number; end_page: number };
type Cited = { page: number; quote: string };
type QuizItem = Cited & { question: string; options: string[]; answer_index: number; explanation: string; level?: string; statements?: string[] };
type ExamPart = Cited & { label: string; marks: number; question: string; answer: string };
type ExamItem = { stimulus: string; parts: ExamPart[] };
type Card = Cited & { front: string; back: string };
type Slide = Cited & { title: string; bullets: string[] };
type Section = Cited & { heading: string; body: string };
type Branch = { label: string; points: (Cited & { text: string })[] };
type Turn = { speaker: 'A' | 'B'; text: string; page: number | null; quote: string | null };
type Kind = 'quiz' | 'flashcards' | 'slides' | 'report' | 'mindmap' | 'audio' | 'exam_mcq' | 'exam_creative';
type Material = { kind: Kind; book_id: string; lesson: Lesson; language: string; seconds?: number; items: (QuizItem | Card | Slide | Section | Branch | Turn | ExamItem)[] };
type Request = <T>(path: string, options?: RequestInit) => Promise<T>;

export function PracticeForm({ bookId, ready, request }: { bookId: string; ready: boolean; request: Request }) {
  const { t } = useI18n();
  const ids = [useId(), useId(), useId()];
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [lessonId, setLessonId] = useState('');
  const [kind, setKind] = useState<Kind>('quiz');
  const [language, setLanguage] = useState<'bn' | 'en'>('bn');
  const [state, setState] = useState<'idle' | 'loading'>('idle');
  const [error, setError] = useState('');
  const [material, setMaterial] = useState<Material | null>(null);

  useEffect(() => {
    let live = true;
    setLessons(null); setLessonId(''); setMaterial(null);
    request<Lesson[]>(`/books/${bookId}/lessons`).then(x => { if (live) { setLessons(x); setLessonId(x[0]?.id ?? ''); } }).catch(() => { if (live) setLessons([]); });
    return () => { live = false; };
  }, [bookId]);

  async function start() {
    setState('loading'); setError('');
    try { setMaterial(await request<{ material: Material }>(`/studio/${kind}`, { method: 'POST', body: JSON.stringify({ book_id: bookId, lesson_id: lessonId, language }) }).then(x => x.material)); }
    catch (e) { setError((e as Error).message); }
    finally { setState('idle'); }
  }

  if (material) return <div className="practice">
    <p className="practice-lesson">{material.lesson.title}{material.lesson.author ? ` · ${material.lesson.author}` : ''}</p>
    {material.kind === 'quiz' || material.kind === 'exam_mcq' ? <Quiz items={material.items as QuizItem[]} /> : material.kind === 'flashcards' ? <Flashcards items={material.items as Card[]} /> : material.kind === 'slides' ? <Slides items={material.items as Slide[]} /> : material.kind === 'exam_creative' ? <ExamCreative items={material.items as ExamItem[]} /> : material.kind === 'mindmap' ? <MindMap items={material.items as Branch[]} title={material.lesson.title} /> : material.kind === 'audio' ? <AudioOverview material={material} /> : <Report items={material.items as Section[]} />}
    <div className="practice-foot"><button className="secondary-button" onClick={() => setMaterial(null)}><ArrowUpRight size={14} />{t('practice.back')}</button></div>
    <p className="practice-note">{t('practice.ai')}</p>
  </div>;

  const canStart = ready && !!lessonId && state === 'idle';
  return <form className="practice" onSubmit={e => { e.preventDefault(); if (canStart) void start(); }}>
    {lessons === null && <p role="status"><Loader2 size={15} className="spin" /> …</p>}
    {lessons !== null && lessons.length === 0 && <p role="status">{t('practice.nolessons')}</p>}
    {!!lessons?.length && <>
      <label htmlFor={ids[0]}>{t('practice.lesson')}</label>
      <select id={ids[0]} className="bn" value={lessonId} onChange={e => setLessonId(e.target.value)}>
        {lessons.map(l => <option key={l.id} value={l.id}>{l.title}{l.author ? ` — ${l.author}` : ''} ({t('practice.pages', { a: l.start_page, b: l.end_page })})</option>)}
      </select>
      <div className="practice-row">
        <div><label htmlFor={ids[1]}>{t('practice.kind')}</label>
          <select id={ids[1]} value={kind} onChange={e => setKind(e.target.value as Kind)}><option value="quiz">{t('practice.quiz')}</option><option value="flashcards">{t('practice.cards')}</option><option value="slides">{t('practice.slides')}</option><option value="report">{t('practice.report')}</option><option value="exam_mcq">{t('practice.examMcq')}</option><option value="exam_creative">{t('practice.examCreative')}</option><option value="mindmap">{t('practice.mindmap')}</option><option value="audio">{t('practice.audio')}</option></select></div>
        <div><label htmlFor={ids[2]}>{t('practice.lang')}</label>
          <select id={ids[2]} value={language} onChange={e => setLanguage(e.target.value as 'en' | 'bn')}><option value="bn">বাংলা</option><option value="en">English</option></select></div>
      </div>
    </>}
    {!ready && <p role="status">{t('guide.unavailable')}</p>}
    {error && <p className="practice-error" role="alert">{error}</p>}
    <button className="primary-button" type="submit" disabled={!canStart}>
      {state === 'loading' ? <><Loader2 size={15} className="spin" />{t(kind === 'audio' ? 'practice.makingAudio' : 'practice.making')}</> : t('practice.make')}
    </button>
  </form>;
}

function Source({ page, quote }: Cited) {
  const { t } = useI18n();
  return <p className="practice-source bn"><strong>{t('pdfPage', { n: page })}</strong> · “{quote}”</p>;
}

function Quiz({ items }: { items: QuizItem[] }) {
  const { t } = useI18n();
  const [deck, setDeck] = useState(items);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [missed, setMissed] = useState<QuizItem[]>([]);
  const [right, setRight] = useState(0);
  const [done, setDone] = useState(false);
  const q = deck[i];

  function pick(n: number) {
    if (picked !== null) return;
    setPicked(n);
    if (n === q.answer_index) setRight(r => r + 1); else setMissed(m => [...m, q]);
  }
  function next() {
    if (i + 1 >= deck.length) { setDone(true); return; }
    setI(i + 1); setPicked(null);
  }
  function restart(next: QuizItem[]) { setDeck(next); setI(0); setPicked(null); setMissed([]); setRight(0); setDone(false); }

  if (done) return <div className="practice-result" role="status">
    <h3>{t('quiz.score', { a: right, n: deck.length })}</h3>
    <div className="practice-foot">
      {missed.length > 0 && <button className="primary-button" onClick={() => restart(missed)}><RotateCcw size={14} />{t('quiz.retryMissed')}</button>}
      <button className="secondary-button" onClick={() => restart(items)}>{t('quiz.again')}</button>
    </div>
  </div>;

  return <div className="quiz">
    <p className="practice-progress">{t('quiz.q', { i: i + 1, n: deck.length })}</p>
    {q.level && <span className="exam-level">{q.level}</span>}
    {!!q.statements?.length && <ol className="exam-statements bn" type="i">{q.statements.map((x, n) => <li key={n}>{x}</li>)}</ol>}
    <h3 className="bn quiz-question">{q.question}</h3>
    <div className="quiz-options" role="group" aria-label={q.question}>
      {q.options.map((o, n) => {
        const state = picked === null ? '' : n === q.answer_index ? 'correct' : n === picked ? 'wrong' : 'dim';
        return <button key={n} className={`quiz-option bn ${state}`} disabled={picked !== null} aria-pressed={picked === n} onClick={() => pick(n)}>
          <span>{o}</span>{state === 'correct' && <Check size={16} />}{state === 'wrong' && <X size={16} />}
        </button>;
      })}
    </div>
    {picked !== null && <div className="quiz-feedback" role="status">
      <strong>{picked === q.answer_index ? t('quiz.correct') : t('quiz.wrong')}</strong>
      <p className="bn">{q.explanation}</p>
      <Source page={q.page} quote={q.quote} />
      <button className="primary-button" onClick={next}>{i + 1 >= deck.length ? t('quiz.finish') : t('quiz.next')}</button>
    </div>}
  </div>;
}

function Flashcards({ items }: { items: Card[] }) {
  const { t } = useI18n();
  const [deck, setDeck] = useState(items);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [missed, setMissed] = useState<Card[]>([]);
  const [known, setKnown] = useState(0);
  const [done, setDone] = useState(false);
  const card = deck[i];

  function mark(knew: boolean) {
    if (knew) setKnown(k => k + 1); else setMissed(m => [...m, card]);
    if (i + 1 >= deck.length) { setDone(true); return; }
    setI(i + 1); setFlipped(false);
  }
  function restart(next: Card[]) { setDeck(next); setI(0); setFlipped(false); setMissed([]); setKnown(0); setDone(false); }

  if (done) return <div className="practice-result" role="status">
    <h3>{t('cards.done', { a: known, n: deck.length })}</h3>
    <div className="practice-foot">
      {missed.length > 0 && <button className="primary-button" onClick={() => restart(missed)}><RotateCcw size={14} />{t('cards.retry')}</button>}
      <button className="secondary-button" onClick={() => restart(items)}>{t('quiz.again')}</button>
    </div>
  </div>;

  return <div className="cards">
    <p className="practice-progress">{t('cards.progress', { i: i + 1, n: deck.length })}</p>
    <button className={`flashcard bn ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped(f => !f)} aria-live="polite">
      <small>{flipped ? t('cards.back') : t('cards.front')}</small>
      <span>{flipped ? card.back : card.front}</span>
      {!flipped && <em>{t('cards.flip')}</em>}
    </button>
    {flipped && <>
      <Source page={card.page} quote={card.quote} />
      <div className="practice-foot">
        <button className="secondary-button" onClick={() => mark(false)}><RotateCcw size={14} />{t('cards.again')}</button>
        <button className="primary-button" onClick={() => mark(true)}><Check size={14} />{t('cards.knew')}</button>
      </div>
    </>}
  </div>;
}

function Slides({ items }: { items: Slide[] }) {
  const { t } = useI18n();
  const [i, setI] = useState(0);
  const slide = items[i];
  return <div className="slides" onKeyDown={e => { if (e.key === 'ArrowRight' && i + 1 < items.length) setI(i + 1); if (e.key === 'ArrowLeft' && i > 0) setI(i - 1); }}>
    <p className="practice-progress" aria-live="polite">{t('ov.slide', { i: i + 1, n: items.length })}</p>
    <article className="slide bn" key={i}>
      <h3>{slide.title}</h3>
      <ul>{slide.bullets.map((b, n) => <li key={n}>{b}</li>)}</ul>
    </article>
    <Source page={slide.page} quote={slide.quote} />
    <div className="practice-foot">
      <button className="secondary-button" disabled={i === 0} onClick={() => setI(i - 1)}>{t('ov.prev')}</button>
      <button className="primary-button" disabled={i + 1 === items.length} onClick={() => setI(i + 1)}>{t('ov.next')}</button>
    </div>
  </div>;
}

function Report({ items }: { items: Section[] }) {
  const { t } = useI18n();
  return <div className="report">
    {items.map((s, n) => <section key={n}>
      <h3 className="bn">{s.heading}</h3>
      <p className="bn">{s.body}</p>
      <p className="practice-source bn"><strong>{t('pdfPage', { n: s.page })}</strong> · “{s.quote}”</p>
    </section>)}
  </div>;
}

function MindMap({ items, title }: { items: Branch[]; title: string }) {
  const { t } = useI18n();
  return <div className="mindmap">
    <h3 className="mindmap-root bn">{title}</h3>
    <ul className="mindmap-branches">
      {items.map((b, n) => <li key={n}>
        <details open>
          <summary className="bn">{b.label}</summary>
          <ul>{b.points.map((p, k) => <li key={k} className="bn">{p.text}<small>{t('pdfPage', { n: p.page })}</small></li>)}</ul>
        </details>
      </li>)}
    </ul>
  </div>;
}

function AudioOverview({ material }: { material: Material }) {
  const { t } = useI18n();
  const turns = material.items as Turn[];
  const names = material.language === 'bn' ? { A: 'সুমি', B: 'রনি' } : { A: 'Sumi', B: 'Roni' };
  const src = `/api/v1/studio/audio/${material.book_id}/${material.lesson.id}/${material.language}`;
  const minutes = material.seconds ? Math.max(1, Math.round(material.seconds / 60)) : null;
  return <div className="audio">
    <audio controls preload="metadata" src={src} aria-label={t('act.audio')} />
    {minutes && <p className="practice-progress">{t('audio.length', { n: minutes })}</p>}
    <details>
      <summary>{t('audio.transcript')}</summary>
      <ol className="transcript">
        {turns.map((x, n) => <li key={n} className="bn"><strong>{names[x.speaker]}</strong> {x.text}{x.page && <small>{t('pdfPage', { n: x.page })}</small>}</li>)}
      </ol>
    </details>
  </div>;
}

function ExamCreative({ items }: { items: ExamItem[] }) {
  const { t } = useI18n();
  const [n, setN] = useState(0);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const item = items[n];
  return <div className="exam">
    <p className="practice-progress">{t('exam.of', { i: n + 1, n: items.length })}</p>
    <div className="exam-stimulus bn"><strong>{t('exam.stimulus')}</strong><p>{item.stimulus}</p><small>{t('exam.aiStimulus')}</small></div>
    {item.parts.map(p => {
      const key = `${n}-${p.label}`;
      return <div key={key} className="exam-part">
        <p className="bn"><strong>{p.label}.</strong> {p.question} <span className="exam-marks">{p.marks === 1 ? t('exam.mark1') : t('exam.marks', { n: p.marks })}</span></p>
        <button className="secondary-button" aria-expanded={!!shown[key]} onClick={() => setShown(v => ({ ...v, [key]: !v[key] }))}>{shown[key] ? t('exam.hide') : t('exam.show')}</button>
        {shown[key] && <div className="exam-answer bn"><p>{p.answer}</p><Source page={p.page} quote={p.quote} /></div>}
      </div>;
    })}
    <div className="practice-foot">
      <button className="secondary-button" disabled={n === 0} onClick={() => setN(n - 1)}>{t('exam.prev')}</button>
      <button className="secondary-button" disabled={n + 1 >= items.length} onClick={() => setN(n + 1)}>{t('exam.next')}</button>
    </div>
  </div>;
}
