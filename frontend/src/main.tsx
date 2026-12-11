import { NotFound } from './NotFound';
import React, { useEffect, useId, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { BookOpen, SquarePen, PanelLeft, BookOpenText, Languages, CircleHelp, ArrowUp, ArrowUpRight, ChevronRight, MessageSquare, Bookmark, Settings, X, Search, Check, Copy, ThumbsUp, Flag, ExternalLink, Loader2, RotateCcw, Trash2, PanelRightClose, Library, FileText, ArrowLeft, ShieldCheck, VolumeHigh, Clapperboard } from './icons';
import { Landing } from './Landing';
import { PixelScene } from './PixelScene';
import { Loader } from './Loader';
import { I18nProvider, LangToggle, serverText, tx, useI18n } from './i18n';
import '@fontsource/instrument-serif';
import { SelectionGroup, setEntryEdge } from './SelectionGroup';
import { AnswerOverview, StudyGuideForm } from './StudyStudio';
import { PracticeForm } from './Practice';
import ReactMarkdown from 'react-markdown';
import '@fontsource-variable/geist';
import './fonts.css';
import '@fontsource/noto-sans-bengali/400.css';
import '@fontsource/noto-sans-bengali/500.css';
import '@fontsource/noto-sans-bengali/600.css';
import './styles.css';

type Book = { id: string; level: string; paper: number; title: string; subtitle: string; color: string; description: string; source_note: string; status: string; pages: number | null; chunks: number | null; version: string | null; pdf_available: boolean; quality?: { usable_pages: number; pages: number } };
type Citation = { evidence_id: string; page: number; quote: string };
type Answer = { id: string; book_id: string; version: string; answer: string; status: string; citations: Citation[]; answer_language: string; elapsed_ms: number };
type Turn = { id?: string; question: string; result: Answer; session_id?: string; book_id?: string };
type Session = { id: string; book_id: string; title: string; created: number };
type Evidence = { text: string; page: number; pdf_url: string; book_id: string };
const initialBooks: Book[] = [
  { id: 'ssc-2026-bangla-1', level: 'SSC', paper: 1, title: 'বাংলা সাহিত্য', subtitle: 'Bangla · First paper', color: 'blue', description: 'গল্প, কবিতা আর সাহিত্যের জগৎ।' },
  { id: 'ssc-2026-bangla-2', level: 'SSC', paper: 2, title: 'বাংলা ব্যাকরণ', subtitle: 'Bangla · Second paper', color: 'green', description: 'ভাষার নিয়ম, ব্যাকরণ ও নির্মিতি।' },
  { id: 'hsc-2026-bangla-1', level: 'HSC', paper: 1, title: 'সাহিত্যপাঠ', subtitle: 'Bangla · First paper', color: 'purple', description: 'সাহিত্যের গভীরে, নতুন ভাবনায়।' },
  { id: 'hsc-2026-bangla-2', level: 'HSC', paper: 2, title: 'বাংলা দ্বিতীয় পত্র', subtitle: 'Bangla · Second paper', color: 'orange', description: 'শুদ্ধ ভাষা, সুন্দর প্রকাশ।' },
].map(b => ({ ...b, status: 'loading', pages: null, chunks: null, version: null, source_note: '', pdf_available: false }));
async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch('/api/v1' + path, { credentials: 'same-origin', ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
  if (!res.ok) { let msg = tx('err.connect'); try { const x = await res.json(); msg = typeof x.detail === 'string' ? serverText(x.detail) : tx('err.input') } catch { } throw new Error(msg) }
  if (res.status === 204) return undefined as T; return res.json();
}
function Cover({ book, small = false }: { book: Book; small?: boolean }) {
  return <div className={`cover ${book.color} ${small ? 'small' : ''}`} aria-hidden="true"><div className="cover-spine" /><div className="cover-label">{book.level} <span>2026</span></div><div className="cover-name bn">{book.title}</div><div className="cover-paper bn">{book.paper === 1 ? 'প্রথম পত্র' : 'দ্বিতীয় পত্র'}</div><svg className="cover-art" viewBox="0 0 200 120" fill="none"><path d="M20 106c25-28 57-22 78-11 30-37 60-43 84-57M99 115V36M99 81C64 84 51 65 47 41c32-1 48 14 52 40ZM101 64c0-32 19-43 40-48 3 27-10 44-40 48Z" stroke="currentColor" strokeWidth="1.4" /><path d="M100 110c11-27 34-33 63-28-8 25-32 36-63 28ZM97 106c-27-5-42-18-43-37" stroke="currentColor" strokeWidth="1.4" /><circle cx="163" cy="29" r="14" stroke="currentColor" strokeWidth="1" /><path d="M26 110h152" stroke="currentColor" opacity=".5" /></svg><span className="cover-footer">পাঠশালা</span></div>
}
function Dialog({ title, children, onClose, wide = false }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close() }, []);
  return <dialog ref={ref} aria-labelledby={titleId} className={`dialog${wide ? ' wide' : ''}`} onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose() }}><header><h2 id={titleId}>{title}</h2><button className="icon-button" aria-label={t('dlg.close')} onClick={onClose}><X size={20} /></button></header>{children}</dialog>
}
function App() {
  const { t, lang } = useI18n();
  const paperName = (n: number) => t(n === 1 ? 'paper1' : 'paper2');
  const filterLabel = (f: string) => f === 'All books' ? t('lib.all') : f;
  const [books, setBooks] = useState(initialBooks), [selected, setSelected] = useState(initialBooks[0].id), [view, setViewNow] = useState<'study' | 'library' | 'saved'>('study');
  // Smooth crossfade between views via the View Transitions API (falls back to an instant switch).
  const setView = (next: 'study' | 'library' | 'saved') => {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches || next === view) { setViewNow(next); return; }
    doc.startViewTransition(() => flushSync(() => setViewNow(next)));
  };
  const [sessions, setSessions] = useState<Session[]>([]), [session, setSession] = useState<string | null>(null), [turns, setTurns] = useState<Turn[]>([]), [question, setQuestion] = useState(''), [pending, setPending] = useState(''), [busy, setBusy] = useState(false);
  const [language, setLanguage] = useState(localStorage.getItem('answer-language') || 'auto'), [filter, setFilter] = useState('All books'), [search, setSearch] = useState(''), [error, setError] = useState(''), [online, setOnline] = useState<boolean | null>(null);
  const [modal, setModal] = useState<'settings' | 'help' | 'book' | 'guide' | 'practice' | null>(null), [mobileNav, setMobileNav] = useState(false), [evidence, setEvidence] = useState<Evidence | null>(null), [evidenceLoading, setEvidenceLoading] = useState(false);
  const [saved, setSaved] = useState<Turn[]>([]), [savedIds, setSavedIds] = useState<Set<string>>(new Set()), [toast, setToast] = useState(''), [status, setStatus] = useState<Record<string, unknown>>({});
  const [overview, setOverview] = useState<{ turn: Turn; slides: boolean } | null>(null);
  const [opening, setOpening] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null), bottom = useRef<HTMLDivElement>(null), requestId = useRef<{ id: string; text: string; language: string } | null>(null);
  useEffect(() => { if (mobileNav) document.getElementById('navigation-close')?.focus() }, [mobileNav]);
  const book = books.find(b => b.id === selected) || books[0];
  const notify = (text: string) => { setToast(text); setTimeout(() => setToast(''), 3000) };
  const refresh = async () => { try { const b = await api<Book[]>('/corpora'); setBooks(b); setOnline(true); const s = await api<Session[]>('/sessions'); setSessions(s) } catch { setOnline(false) } };
  useEffect(() => { refresh(); api<Turn[]>('/saved').then(x => { setSaved(x); setSavedIds(new Set(x.map(t => t.result.id))) }).catch(() => { }); const t = setInterval(refresh, 15000); return () => clearInterval(t) }, []);
  useEffect(() => { localStorage.setItem('answer-language', language) }, [language]);
  useEffect(() => { if (turns.length || pending) bottom.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'end' }) }, [turns, pending]);
  const reset = (id = selected) => { if (busy) return; setSelected(id); setSession(null); setTurns([]); setQuestion(''); setPending(''); setError(''); setEvidence(null); setView('study'); setMobileNav(false); requestId.current = null };
  const openSession = async (s: Session) => { if (busy || opening) return; setOpening(true); setMobileNav(false); setError(''); try { const data = await api<{ messages: Turn[] }>('/sessions/' + s.id + '/messages'); setSelected(s.book_id); setSession(s.id); setTurns(data.messages); setQuestion(''); setEvidence(null); setView('study'); requestId.current = null } catch (e) { setError((e as Error).message) } finally { setOpening(false) } };
  const submit = async (text = question) => {
    text = text.trim(); if (!text || busy) return;
    if (!online) { setError(t('err.offline')); return }
    if (book.status !== 'ready') { setError(t('err.preparing')); return }
    setBusy(true); setPending(text); setQuestion(''); setError(''); setView('study');
    if (!requestId.current || requestId.current.text !== text || requestId.current.language !== language) requestId.current = { id: crypto.randomUUID(), text, language };
    try {
      let sid = session; if (!sid) { const s = await api<{ id: string }>('/sessions', { method: 'POST', body: JSON.stringify({ collection_id: selected }) }); sid = s.id; setSession(sid) }
      const answer = await api<Answer>(`/sessions/${sid}/messages`, { method: 'POST', body: JSON.stringify({ text, answer_language: language, client_message_id: requestId.current.id }) });
      setTurns(t => [...t, { question: text, result: answer }]); requestId.current = null; refresh();
    } catch (e) { setError((e as Error).message); setQuestion(text) } finally { setPending(''); setBusy(false); input.current?.focus() }
  };
  const showEvidence = async (c: Citation, sid = session) => { if (!sid) return; setEvidenceLoading(true); try { const x = await api<Evidence>(`/sessions/${sid}/evidence/${c.evidence_id}`); setEvidence(x) } catch (e) { notify((e as Error).message) } finally { setEvidenceLoading(false) } };
  const toggleSave = async (answer: Answer) => { const enabled = !savedIds.has(answer.id); try { await api(`/messages/${answer.id}/saved`, { method: 'PUT', body: JSON.stringify({ enabled }) }); setSavedIds(s => { const n = new Set(s); enabled ? n.add(answer.id) : n.delete(answer.id); return n }); setSaved(await api<Turn[]>('/saved')); notify(enabled ? t('toast.saved') : t('toast.unsaved')) } catch (e) { notify((e as Error).message) } };
  const feedback = async (id: string, rating: string) => { try { await api(`/messages/${id}/feedback`, { method: 'PUT', body: JSON.stringify({ rating }) }); notify(t('toast.feedback')) } catch (e) { notify((e as Error).message) } };
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); notify(t('toast.copied')) } catch { notify(t('toast.clip')) } };
  const deleteSession = async (s: Session) => { try { await api('/sessions/' + s.id, { method: 'DELETE' }); if (session === s.id) reset(); refresh(); const x = await api<Turn[]>('/saved'); setSaved(x); setSavedIds(new Set(x.map(t => t.result.id))); notify(t('toast.deleted')) } catch (e) { notify((e as Error).message) } };
  const bookChoices = books.filter(b => (filter === 'All books' || b.level === filter) && (`${b.title} ${b.level} ${b.subtitle}`.toLowerCase().includes(search.toLowerCase())));
  const prompts = book.paper === 1 ? ['এই বইয়ের একটি কবিতার মূলভাব বুঝিয়ে দাও', 'গল্পের প্রধান চরিত্র সম্পর্কে জানতে চাই', 'Explain a passage in simple English'] : ['সমাস কী? উদাহরণ দিয়ে বুঝিয়ে দাও', 'শুদ্ধ বানানের নিয়মগুলো বুঝিয়ে দাও', 'Explain a grammar rule with an example'];
  const renderTurn = (turn: Turn, isSaved = false) => <article className="turn" key={turn.result.id}><div className="question-row"><span className="avatar">{t('you')}</span><h3 className="bn">{turn.question}</h3></div><div className="answer-row"><div className="assistant-avatar"><BookOpen size={18} /></div><div className="answer-body"><div className="answer-heading"><strong>Pathshala</strong><span>{turn.result.status === 'answered' ? t('turn.answered') : turn.result.status === 'needs_clarification' ? t('turn.clarify') : t('turn.none')}</span></div><div className="answer-text bn"><ReactMarkdown>{turn.result.answer}</ReactMarkdown></div>{turn.result.citations.length > 0 && <div className="citations-label">{t('turn.source')}<div className="citations">{turn.result.citations.map((c, i) => <button key={c.evidence_id} onClick={() => showEvidence(c, turn.session_id || session)}><FileText size={14} /><span>{i + 1}. {t('pdfPage', { n: c.page })}</span><ArrowUpRight size={13} /></button>)}</div></div>}<div className="answer-actions"><button aria-label={t('act.copy')} onClick={() => copy(turn.result.answer)}><Copy size={15} /></button><button aria-label={savedIds.has(turn.result.id) ? t('act.unsave') : t('act.save')} className={savedIds.has(turn.result.id) ? 'saved-active' : ''} onClick={() => toggleSave(turn.result)}><Bookmark size={15} /></button><button aria-label={t('act.helpful')} onClick={() => feedback(turn.result.id, 'helpful')}><ThumbsUp size={15} /></button><button aria-label={t('act.report')} onClick={() => feedback(turn.result.id, 'incorrect')}><Flag size={15} /></button>{isSaved && <span>{t('act.saved')}</span>}</div>
    {turn.result.status === 'answered' && turn.result.citations.length > 0 && <div className="studio-answer-tools" aria-label={t('act.tools')}>
      <button className="secondary-button" onClick={() => setOverview({ turn, slides: false })}><VolumeHigh size={14} /> {t('act.audio')}</button>
      <button className="secondary-button" onClick={() => setOverview({ turn, slides: true })}><Clapperboard size={14} /> {t('act.slides')}</button>
    </div>}</div></div></article>;
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">{t('skip')}</a>
    {mobileNav && <div className="nav-overlay" onClick={() => setMobileNav(false)} />}
    <aside id="workspace-navigation" className={`sidebar ${mobileNav ? 'open' : ''}`} onKeyDown={e => { if (e.key === 'Escape' && mobileNav) { setMobileNav(false); document.getElementById('navigation-toggle')?.focus() } }}>
      <div className="workspace-header">
        <a className="brand" href="/" aria-label={t('home')}><span className="brand-mark" lang="bn">প</span><span><strong>Pathshala</strong><small>{t('brand.sub')}</small></span></a>
        <button id="navigation-close" className="icon-button mobile-menu" aria-label={t('nav.close')} onClick={() => { setMobileNav(false); document.getElementById('navigation-toggle')?.focus() }}><X size={20} /></button>
      </div>
      <button className="new-chat" onClick={() => reset()} disabled={busy}><SquarePen size={17} />{t('nav.new')}</button>
      <nav aria-label={t('nav.main')}>
        <button aria-current={view === 'study' ? 'page' : undefined} onClick={() => { setView('study'); setMobileNav(false) }}><MessageSquare size={18} />{t('nav.study')}</button>
        <button aria-current={view === 'library' ? 'page' : undefined} onClick={() => { setView('library'); setMobileNav(false) }}><Library size={18} />{t('nav.library')}<span className="count">{lang === 'bn' ? books.length.toLocaleString('bn-BD') : books.length}</span></button>
        <button aria-current={view === 'saved' ? 'page' : undefined} onClick={() => { setView('saved'); setMobileNav(false) }}><Bookmark size={18} />{t('nav.saved')}{saved.length > 0 && <span className="count">{saved.length}</span>}</button>
      </nav>
      <div className="sidebar-divider" />
      <div className="recent-heading">{t('nav.recent')}</div>
      <div className="recent-list">{sessions.length === 0 ? <p className="recent-empty">{t('nav.none')}</p> : sessions.slice(0, 8).map(s => <div className={`recent-item ${session === s.id ? 'selected' : ''}`} key={s.id}><button onClick={() => openSession(s)} disabled={busy}><MessageSquare size={15} /><span>{s.title === 'New conversation' ? t('nav.new') : s.title}</span></button><button className="delete-chat" aria-label={t('nav.delete', { title: s.title === 'New conversation' ? t('nav.new') : s.title })} onClick={() => deleteSession(s)} disabled={busy}><Trash2 size={15} /></button></div>)}</div>
      <div className="sidebar-bottom">
        <button onClick={() => { setModal('help'); setMobileNav(false) }}><CircleHelp size={18} />{t('nav.help')}</button>
        <button onClick={() => { api<Record<string, unknown>>('/status').then(setStatus).catch(() => { }); setModal('settings'); setMobileNav(false) }}><Settings size={18} />{t('nav.prefs')}</button>
      </div>
    </aside>
    <div className={`main-shell ${evidence ? 'with-evidence' : ''}`}>
      <header className="topbar">
        <div className="topbar-left"><button id="navigation-toggle" className="icon-button mobile-menu" aria-label={t('nav.open')} aria-expanded={mobileNav} aria-controls="workspace-navigation" onClick={() => setMobileNav(true)}><PanelLeft size={20} /></button><span className="topbar-muted">{t('top.workspace')}</span><ChevronRight size={14} /><span>{view === 'library' ? t('nav.library') : view === 'saved' ? t('nav.saved') : t('nav.study')}</span></div>
        <div className="topbar-right"><LangToggle /><button className="source-trust" onClick={() => setModal('help')}><CircleHelp size={17} /><span>{t('top.help')}</span></button></div>
      </header>
      <main id="main-content" tabIndex={-1} className={view === 'study' && (turns.length || pending) ? 'conversation-main' : 'welcome-main'}>
        {view === 'study' && <>
          {turns.length === 0 && !pending ? <div className="welcome">
            <section className="study-hero" aria-labelledby="study-title">
              <div className="hero-copy"><span className="hero-label"><BookOpenText size={17} />{t('study.label')}</span><h1 id="study-title" className="bn" lang="bn">পড়া হোক একটু সহজ।</h1><p>{t('study.sub')}</p></div>
              <PixelScene className="study-canvas" />
            </section>
            <section className="source-picker" aria-labelledby="source-title"><div className="section-heading"><h2 id="source-title">{t('pick.h')}</h2><button onClick={() => setView('library')}>{t('nav.library')}<ArrowUpRight size={16} /></button></div>
              <SelectionGroup className="book-picker" label={t('pick.group')} value={selected}>{books.map(b => <button className={`book-choice ${b.color} ${selected === b.id ? 'selected' : ''}`} key={b.id} onClick={() => reset(b.id)} onPointerEnter={setEntryEdge} aria-pressed={selected === b.id}><span className="book-tile-icon"><BookOpenText size={19} /></span><span className="book-choice-info"><strong className="bn" lang="bn">{b.title}</strong><span>{b.level} · {t('paperN', { n: b.paper })}</span></span>{selected === b.id && <Check className="choice-check" size={15} />}</button>)}</SelectionGroup>
            </section>
          </div> : <div className="conversation-book"><button onClick={() => reset()} className="icon-button" aria-label={t('conv.back')} disabled={busy}><ArrowLeft size={18} /></button><div className={`book-mini ${book.color}`}><BookOpen size={18} /></div><div><strong className="bn">{book.title}</strong><span>{t('conv.line', { level: book.level, year: 2026, ord: t(book.paper === 1 ? 'first' : 'second') })}</span></div><button className="book-details" onClick={() => setModal('book')}>{t('conv.details')}<ChevronRight size={14} /></button></div>}
          <section className="studio-entry" aria-label={t('studio.name')}>
            <div><BookOpenText size={17} /><span>{t('studio.name')}</span></div>
            <button className="secondary-button" disabled={busy || opening} onClick={() => setModal('guide')}>{t('studio.new')}</button>
            <button className="secondary-button" disabled={busy || opening} onClick={() => setModal('practice')}>{t('practice.open')}</button>
          </section>
          {turns.length > 0 && <div className="conversation">{turns.map(t => renderTurn(t))}</div>}
          {pending && <div className="turn pending-turn"><div className="question-row"><span className="avatar">You</span><h3 className="bn">{pending}</h3></div><div className="pending-answer" role="status"><div className="assistant-avatar"><BookOpen size={18} /></div><Loader2 size={17} className="spin" /><span>{t('pending')}</span></div></div>}
          <div ref={bottom} />
          <section aria-label={t('composer.section')} className={`composer-section ${turns.length || pending ? 'sticky-composer' : ''}`}><div className="composer"><textarea ref={input} value={question} maxLength={2000} onChange={e => { setQuestion(e.target.value); requestId.current = null }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() } }} placeholder={t('composer.ph')} aria-label={t('composer.q')} disabled={busy} /><div className="composer-bottom"><button className="selected-book-chip" onClick={() => setModal('book')}><BookOpen size={14} />{t(book.paper === 1 ? 'composer.chip1' : 'composer.chip2', { level: book.level })}<ChevronRight size={12} /></button><div className="composer-tools"><label className="language-choice"><span>{t('composer.answerIn')}</span><select aria-label={t('composer.langAria')} value={language} onChange={e => setLanguage(e.target.value)}><option value="auto">{t('auto')}</option><option value="bn">বাংলা</option><option value="en">English</option></select></label><button className="send-button" onClick={() => submit()} aria-label={t('composer.send')} disabled={!question.trim() || busy}>{busy ? <Loader2 size={20} className="spin" /> : <ArrowUp size={21} />}</button></div></div></div>{error && <div className="error-banner" role="alert"><span>{error}</span><button onClick={() => { refresh(); setError('') }} aria-label={t('composer.dismiss')}><X size={15} /></button></div>}<div className="composer-note"><ShieldCheck size={13} /><span>{t('composer.note')}</span><span className="keyboard-hint">{t('composer.hint')}</span></div></section>
          {turns.length === 0 && !pending && <>
            <section className="ideas" aria-labelledby="ideas-title"><h2 id="ideas-title">{t('ideas.h')}</h2><div className="prompt-grid">{prompts.map((p, i) => <button key={p} onClick={() => { setQuestion(p); input.current?.focus() }}><span className={`prompt-icon p${i}`}>{i === 0 ? <MessageSquare size={17} /> : i === 1 ? <BookOpenText size={17} /> : <Languages size={17} />}</span><span className="bn" lang={i === 2 ? 'en' : 'bn'}>{p}</span><ArrowUpRight size={14} /></button>)}</div></section>
            <div className="availability"><span className={`availability-dot ${online && book.status === 'ready' ? 'ready' : ''}`} /><span role="status">{!online ? (online === null ? t('connecting') : t('offline')) : book.status === 'ready' ? t('avail.pages', { n: book.pages ?? 0 }) : t('avail.pending')}</span><button onClick={() => setModal('book')}>{t('avail.details')}</button></div>
          </>}
        </>}
        {view === 'library' && <section className="library-page"><h1>{t('nav.library')}</h1><p>{t('lib.p')}</p><div className="library-toolbar"><SelectionGroup className="tabs" label={t('lib.filter')} value={filter}>{['All books', 'SSC', 'HSC'].map(f => <button aria-pressed={filter === f} key={f} onClick={() => setFilter(f)}>{filterLabel(f)}</button>)}</SelectionGroup><label className="search"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('lib.find')} aria-label={t('lib.find')} /></label></div><div className="library-grid">{bookChoices.map(b => <article className="library-book" key={b.id}><button className="cover-button" aria-label={t('lib.cover', { level: b.level, paper: t('paperN', { n: b.paper }), title: b.title })} onClick={() => reset(b.id)} disabled={busy}><Cover book={b} /></button><div className="library-book-meta"><span className={`level-label ${b.color}`}>{b.level} {lang === 'bn' ? '২০২৬' : '2026'}</span><span>{paperName(b.paper)}</span></div><h2 className="bn">{b.title}</h2><p className="bn">{b.description}</p><div className="book-availability"><span className={`availability-dot ${b.status === 'ready' ? 'ready' : ''}`} />{b.status === 'ready' ? t('lib.ready', { n: b.pages ?? 0 }) : t('lib.preparing')}</div><button className="study-book" onClick={() => reset(b.id)} disabled={busy}>{t('lib.study')}<ArrowUpRight size={16} /></button></article>)}</div>{bookChoices.length === 0 && <div className="empty-state"><Search size={30} /><h2>{t('lib.noneH')}</h2><p>{t('lib.noneP')}</p></div>}<div className="library-footnote"><ShieldCheck size={17} /><p>{t('lib.foot')}</p></div></section>}
        {view === 'saved' && <section className="saved-page"><h1>{t('nav.saved')}</h1><p>{t('saved.p')}</p>{saved.length === 0 ? <div className="empty-state"><div className="empty-icon"><Bookmark size={29} /></div><h2>{t('saved.noneH')}</h2><p>{t('saved.noneP')}</p><button className="primary-button" onClick={() => setView('study')}>{t('saved.first')}<ArrowUpRight size={16} /></button></div> : saved.map(t => renderTurn(t, true))}</section>}
      </main></div>
    {evidence && <aside className="evidence-panel" aria-label={t('ev.aria')}><header><div><FileText size={18} /><strong>{t('ev.h')}</strong></div><button className="icon-button" aria-label={t('ev.close')} onClick={() => setEvidence(null)}><PanelRightClose size={19} /></button></header><div className="evidence-book"><span>{books.find(b => b.id === evidence.book_id)?.level} · {t('pdfPage', { n: evidence.page })}</span><h2 className="bn">{books.find(b => b.id === evidence.book_id)?.title}</h2></div><div className="source-excerpt bn">{evidence.text}</div><a className="open-pdf" href={evidence.pdf_url} target="_blank" rel="noreferrer">{t('ev.pdf')}<ExternalLink size={16} /></a><p className="evidence-disclaimer">{t('ev.note')}</p></aside>}
    {evidenceLoading && <div className="toast" role="status"><Loader2 size={16} className="spin" />{t('toast.source')}</div>}{toast && <div className="toast" role="status"><Check size={16} />{toast}</div>}
    {opening && <div className="toast" role="status"><Loader2 size={16} className="spin" />{t('toast.convo')}</div>}
    {modal === 'guide' && <Dialog title={t('studio.new')} onClose={() => setModal(null)}>
      <StudyGuideForm available={online === true && book.status === 'ready'} onGenerate={text => { setModal(null); void submit(text) }} />
    </Dialog>}
    {modal === 'practice' && <Dialog title={t('practice.title')} wide onClose={() => setModal(null)}>
      <PracticeForm bookId={selected} ready={online === true && book.status === 'ready'} request={api} />
    </Dialog>}
    {overview && <Dialog title={overview.slides ? t('act.slides') : t('act.audio')} onClose={() => setOverview(null)}>
      <AnswerOverview answer={overview.turn.result.answer} language={overview.turn.result.answer_language} slides={overview.slides}
        sources={overview.turn.result.citations} onSource={id => {
          const source = overview.turn.result.citations.find(c => c.evidence_id === id);
          const sourceSession = overview.turn.session_id || session;
          setOverview(null);
          if (source) void showEvidence(source, sourceSession);
        }} />
    </Dialog>}
    {modal === 'help' && <Dialog title={t('nav.help')} onClose={() => setModal(null)}><div className="help-steps">{[[BookOpen, t('help.s1h'), t('help.s1p')], [MessageSquare, t('help.s2h'), t('help.s2p')], [FileText, t('help.s3h'), t('help.s3p')]].map(([Icon, title, body], i) => { const I = Icon as typeof BookOpen; return <div key={i}><span><I size={20} /></span><section><h3>{title as string}</h3><p>{body as string}</p></section></div> })}</div><div className="dialog-note">{t('help.note')}</div></Dialog>}
    {modal === 'book' && <Dialog title={t('book.h')} onClose={() => setModal(null)}><div className="book-modal"><Cover book={book} small /><div><span className={`level-label ${book.color}`}>{t('book.levelLine', { level: book.level, year: 2026, paper: t('paperN', { n: book.paper }) })}</span><h2 className="bn">{book.title}</h2><p>{book.status === 'ready' ? t('book.counts', { n: book.pages ?? 0, m: book.chunks ?? 0 }) : t('book.indexing')}</p></div></div><div className="dialog-note">{book.source_note || t('book.noSource')}</div>{book.quality && <p className="source-quality">{t('book.quality', { a: book.quality.usable_pages, b: book.quality.pages })}</p>}<button className="primary-button" onClick={() => { setModal(null); setView('library') }}>{t('book.other')}<ArrowUpRight size={16} /></button></Dialog>}
    {modal === 'settings' && <Dialog title={t('nav.prefs')} onClose={() => setModal(null)}><div className="setting-row"><div><h3>{t('lang.label')}</h3><p>{t('set.uiHint')}</p></div><LangToggle /></div><div className="setting-row"><div><h3>{t('set.answerLang')}</h3><p>{t('set.answerHint')}</p></div><select value={language} onChange={e => setLanguage(e.target.value)} aria-label={t('set.answerAria')}><option value="auto">{t('auto')}</option><option value="bn">বাংলা</option><option value="en">English</option></select></div><div className="setting-row"><div><h3>{t('set.privacy')}</h3><p>{t('set.privacyP')}</p></div><ShieldCheck size={20} /></div><details className="technical-details"><summary>{t('set.details')}</summary><dl>{[[t('set.model'), status.generator], [t('set.search'), status.embedding], [t('set.retrieval'), status.retrieval], [t('set.key'), status.gemini_configured ? t('set.configured') : t('set.notConfigured')], [t('set.rerank'), status.reranker_enabled ? t('set.enabled') : t('set.notEnabled')]].map(([k, v]) => <React.Fragment key={String(k)}><dt>{String(k)}</dt><dd>{String(v || t('set.unavailable'))}</dd></React.Fragment>)}</dl></details><button className="secondary-button" onClick={() => { refresh(); notify(t('toast.refreshed')) }}><RotateCcw size={15} />{t('set.refresh')}</button></Dialog>}
  </div>
}
const path = location.pathname.replace(/\/+$/, '') || '/';
const route = path === '/study' ? 'study' : path === '/' || path === '/index.html' ? 'home' : '404';
document.documentElement.classList.add('is-loading');
createRoot(document.getElementById('root')!).render(<React.StrictMode><I18nProvider>{route === 'study' ? <App /> : route === 'home' ? <Landing /> : <NotFound />}<Loader /></I18nProvider></React.StrictMode>);
