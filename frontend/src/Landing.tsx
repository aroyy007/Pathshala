import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowUpRight, BookOpen, Check, FileText, Languages, MessageSquare, ShieldCheck, Search, Bookmark } from './icons';
import { PixelScene } from './PixelScene';
import { LangToggle, useI18n } from './i18n';
import '@fontsource/instrument-serif';
import './landing.css';

/* ---------- small helpers ---------- */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (!('IntersectionObserver' in window)) { el.classList.add('in'); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('in'); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return ref;
}
function Reveal({ children, className = '', delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useReveal<HTMLDivElement>();
  return <div ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

/* Flip Words: the highlighted phrase swaps with a blur + per-letter rise. */
function FlipWords({ words, byWord }: { words: string[]; byWord: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setI(x => (x + 1) % words.length), 3000);
    return () => clearInterval(id);
  }, [words]);
  let n = 0;
  return <span className="flip" aria-hidden="true"><span key={i} className="flip-word">
    {words[i].split(' ').map((w, wi) => <span className="flip-w" key={wi}>{byWord /* Bengali letters join, so they animate as whole words */ ? <span className="flip-l" style={{ ['--i' as string]: n++ * 6 } as CSSProperties}>{w}</span> : [...w].map((ch, ci) => <span className="flip-l" key={ci} style={{ ['--i' as string]: n++ } as CSSProperties}>{ch}</span>)}{'\u00a0'}</span>)}
  </span></span>;
}

/* Text Generate: words fade/un-blur in one after another when the heading scrolls into view. */
function GenText({ text }: { text: string }) {
  let n = 0;
  return <>{text.split('|').map((line, li) => <span key={li}>{li > 0 && <br />}{line.split(' ').map((w, wi) =>
    <span key={wi}><span className="gen-word" style={{ ['--i' as string]: n++ } as CSSProperties}>{w}</span>{' '}</span>)}</span>)}</>;
}

/* Infinite Moving Cards: sample questions drift past, paused on hover. */
const PROMPTS = [
  'অপরিচিতা গল্পে কল্যাণীর চরিত্র কেমন?', 'Explain সমাস with two examples', 'kobitar mulbhab ki?',
  'What is the theme of this poem?', 'সন্ধি বিচ্ছেদ করো', 'Summarise chapter 3 in simple English',
];
function Marquee() {
  const { t } = useI18n();
  return <div className="marquee" aria-label={t('marquee.aria')}>
    <div className="marquee-track" aria-hidden="true">{[...PROMPTS, ...PROMPTS].map((q, i) => <span className="marquee-card bn" key={i}><MessageSquare size={13} />{q}</span>)}</div>
  </div>;
}

/* Sparkles: small pixel twinkles in the sky section. */
function Sparkles() {
  return <div className="sky-sparkles" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => {
    const a = (i * 37 + 11) % 100, b = (i * 61 + 23) % 100;
    return <i key={i} style={{ left: `${a}%`, top: `${b}%`, animationDelay: `${(i % 7) * 0.55}s`, ['--s' as string]: `${3 + (i % 3) * 2}px` } as CSSProperties} />;
  })}</div>;
}

const BOOK_DATA = [
  { level: 'SSC', paper: 1, title: 'বাংলা সাহিত্য', color: 'blue', chapters: 'গল্প · কবিতা · প্রবন্ধ' },
  { level: 'SSC', paper: 2, title: 'বাংলা ব্যাকরণ', color: 'green', chapters: 'ধ্বনি · শব্দ · বাক্য' },
  { level: 'HSC', paper: 1, title: 'সাহিত্যপাঠ', color: 'purple', chapters: 'কবিতা · নাটক · উপন্যাস' },
  { level: 'HSC', paper: 2, title: 'বাংলা দ্বিতীয় পত্র', color: 'orange', chapters: 'নির্মিতি · রচনা · অনুবাদ' },
];

/* ---------- word-search grid (animated highlight, like a "build across industries" board) ---------- */
const GRID_W = 17;
const WORDS = [
  { word: 'GRAMMAR', row: 0, col: 1 }, { word: 'POETRY', row: 2, col: 3 }, { word: 'CITATION', row: 4, col: 2 },
  { word: 'ESSAY', row: 6, col: 4 }, { word: 'SSC', row: 1, col: 11 }, { word: 'HSC', row: 3, col: 6 },
];
function buildGrid() {
  let seed = 17; const r = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const cells = Array.from({ length: 8 }, () => Array.from({ length: GRID_W }, () => letters[Math.floor(r() * 26)]));
  WORDS.forEach(w => [...w.word].forEach((ch, i) => { cells[w.row][w.col + i] = ch; }));
  return cells;
}
function WordSearch() {
  const cells = useRef(buildGrid()).current;
  const [active, setActive] = useState(0);
  useEffect(() => { const id = setInterval(() => setActive(a => (a + 1) % WORDS.length), 2200); return () => clearInterval(id); }, []);
  const w = WORDS[active], { t } = useI18n();
  return <div className="wordsearch" role="img" aria-label={t('grid.aria')}>
    {cells.map((row, y) => <div className="ws-row" key={y}>{row.map((ch, x) => {
      const on = y === w.row && x >= w.col && x < w.col + w.word.length;
      const first = on && x === w.col, last = on && x === w.col + w.word.length - 1;
      return <span key={x} className={`ws-cell${on ? ' on' : ''}${first ? ' first' : ''}${last ? ' last' : ''}`}>{ch}</span>;
    })}</div>)}
  </div>;
}

/* ---------- hero floating "task" cards ---------- */
function TaskCards() {
  const { t } = useI18n();
  const items = [
    { state: 'done', label: t('task.ready'), text: t('task.readyText') },
    { state: 'done', label: t('task.cite'), text: t('task.citeText') },
    { state: 'run', label: t('task.reading'), text: t('task.readingText') },
  ];
  return <div className="task-cards" aria-hidden="true">{items.map((t, i) => <div key={i} className={`task-card ${t.state}`} style={{ animationDelay: `${i * 0.9}s` }}>
    <span className="dot" /><span className="tl">{t.label}</span><span className="tt bn">{t.text}</span>
  </div>)}</div>;
}

/* ---------- product mock cards ---------- */
function ChatMock() {
  const { t } = useI18n();
  return <div className="mock chat-mock">
    <div className="mock-bar"><span /><span /><span /><em>Pathshala · ssc-2026-bangla-1</em></div>
    <div className="chat-body">
      <div className="bubble user bn">অপরিচিতা গল্পে কল্যাণীর চরিত্র কেমন?</div>
      <div className="bubble ai">
        <p>কল্যাণী আত্মমর্যাদাবোধসম্পন্ন, দৃঢ়চেতা ও আধুনিক মানসিকতার নারী। সে অন্যায় পণপ্রথার বিরুদ্ধে নিজের অবস্থান স্পষ্ট করেছে।</p>
        <div className="cite-row"><span className="cite"><FileText size={12} /> {t('mock.page', { n: 42 })}</span><span className="cite"><FileText size={12} /> {t('mock.page', { n: 45 })}</span><span className="cite ok"><ShieldCheck size={12} /> {t('mock.grounded')}</span></div>
      </div>
      <div className="typing"><i /><i /><i /></div>
    </div>
  </div>;
}
function RoadmapMock() {
  const { t } = useI18n();
  return <div className="mock roadmap-mock">
    <div className="rm-col"><h4>{t('rm.today')}</h4><div className="rm-card">অপরিচিতা<small>{t('rm.read', { n: 18 })}</small></div><div className="rm-card faded">বঙ্গভাষা<small>{t('rm.revise')}</small></div></div>
    <div className="rm-col"><h4>{t('rm.week')}</h4><div className="rm-card hl">{t('rm.practice')}<small>{t('rm.cited', { n: 12 })}</small></div><div className="rm-card faded">{t('rm.drill')}<small>ব্যাকরণ</small></div></div>
    <div className="rm-col"><h4>{t('rm.exam')}</h4><div className="rm-card faded">{t('rm.full')}<small>{t('rm.all')}</small></div></div>
  </div>;
}
function SourceMock() {
  const { t } = useI18n();
  return <div className="mock source-mock">
    <div className="page"><div className="pg-head">পৃষ্ঠা ৪২</div>{Array.from({ length: 9 }, (_, i) => <i key={i} className={i === 3 || i === 4 ? 'mark' : ''} style={{ width: `${68 + ((i * 37) % 30)}%` }} />)}</div>
    <div className="pop"><Search size={13} /> {t('src.unit')}{' '}<br /><small>{t('src.pages')}</small></div>
  </div>;
}
function StatsMock() {
  const { t } = useI18n();
  return <div className="mock stats-mock">
    <div className="stat-row"><div><small>{t('stat.q')}</small><b>234</b></div><div><small>{t('stat.c')}</small><b>98%</b></div><div><small>{t('stat.p')}</small><b>412</b></div></div>
    <svg viewBox="0 0 300 90" preserveAspectRatio="none"><path d="M0 70 C30 60 50 66 80 48 S130 52 160 34 S230 40 300 8" /><path className="fill" d="M0 70 C30 60 50 66 80 48 S130 52 160 34 S230 40 300 8 V90 H0Z" /></svg>
  </div>;
}

export function Landing() {
  const [menu, setMenu] = useState(false);
  const { t, lang } = useI18n();
  const BOOKS = BOOK_DATA.map(b => ({ ...b, paper: t(b.paper === 1 ? 'paper1' : 'paper2') }));
  const intro = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    // light parallax: hero copy drifts down and fades as you scroll
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = intro.current, y = window.scrollY; if (!el || y > 1000) return;
        el.style.transform = `translate3d(0, ${(y * 0.16).toFixed(1)}px, 0)`; el.style.opacity = String(Math.max(0, 1 - y / 640));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    // spotlight glow on mock/cards + subtle 3D tilt on book cards (pointer devices only)
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const onMove = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('.mock, .book-card, .final-card'); if (!t) return;
      const r = t.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      t.style.setProperty('--mx', `${x}px`); t.style.setProperty('--my', `${y}px`);
      if (t.classList.contains('book-card')) { t.style.setProperty('--rx', `${((y / r.height - 0.5) * -7).toFixed(2)}deg`); t.style.setProperty('--ry', `${((x / r.width - 0.5) * 7).toFixed(2)}deg`); }
    };
    const onOut = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('.book-card');
      if (t && !t.contains(e.relatedTarget as Node)) { t.style.setProperty('--rx', '0deg'); t.style.setProperty('--ry', '0deg'); }
    };
    if (fine) { document.addEventListener('pointermove', onMove); document.addEventListener('pointerout', onOut); }
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); document.removeEventListener('pointermove', onMove); document.removeEventListener('pointerout', onOut); };
  }, []);
  return <div className="landing">
    <a className="skip-link" href="#landing-main">{t('skip')}</a>

    {/* ============ HERO ============ */}
    <section className="landing-hero" aria-labelledby="landing-title">
      <PixelScene className="hero-canvas" />
      <header className="landing-header">
        <a className="landing-brand" href="/" aria-label={t('home')}><span className="wordmark">Pathshala</span></a>
        <nav className={`nav-pills${menu ? ' open' : ''}`} aria-label={t('nav.aria')} onClick={e => { if ((e.target as HTMLElement).closest('a')) setMenu(false); }}>
          <div className="pill-group"><span className="pill-label">{t('nav.howto')}</span><a href="#how-it-works">{t('nav.ask')}</a><a href="#roadmap">{t('nav.read')}</a><a href="#sources">{t('nav.check')}</a></div>
          <div className="pill-group"><a href="#textbooks">{t('nav.books')}</a></div>
          <div className="pill-group"><a href="#grid">{t('nav.subjects')}</a></div>
          <LangToggle className="landing-lang" />
          <a className="btn light" href="/study">{t('cta.start')}</a>
        </nav>
        <button className="menu-btn" aria-label={t('menu')} aria-expanded={menu} onClick={() => setMenu(m => !m)}><span /><span /><span /></button>
      </header>
      <div className="landing-intro" ref={intro}>
        <h1 id="landing-title" aria-label={t('hero.aria')}><span aria-hidden="true">{t('hero.pre')}<FlipWords words={t('hero.flip').split('|')} byWord={lang === 'bn'} />{t('hero.post')}</span></h1>
        <p className="landing-lede">{t('hero.lede')}</p>
        <div className="landing-actions"><a className="btn light glow" href="/study">{t('cta.start')}</a><a className="btn ghost" href="#how-it-works">{t('hero.how')}</a></div>
      </div>
      <TaskCards />
    </section>

    <main id="landing-main" tabIndex={-1}>
      {/* ============ TRUST ROW ============ */}
      <section className="trust">
        <div className="trust-row">{BOOKS.map(b => <span key={b.title} className="bn" lang="bn">{b.title}</span>)}</div>
        <p>{t('trust.line')}</p>
        <Marquee />
      </section>

      {/* ============ PLATFORM ============ */}
      <section className="platform" id="how-it-works" aria-labelledby="how-title">
        <Reveal><h2 id="how-title"><GenText text={t('platform.h2')} /></h2></Reveal>
        <Reveal delay={100}><ChatMock /></Reveal>
        <div className="triple">
          <Reveal><h3>{t('tri1.h')}</h3><p>{t('tri1.p')}</p></Reveal>
          <Reveal delay={80}><h3>{t('tri2.h')}</h3><p>{t('tri2.p')}</p></Reveal>
          <Reveal delay={160}><h3>{t('tri3.h')}</h3><p>{t('tri3.p')}</p></Reveal>
        </div>
        <Reveal className="center"><a className="btn dark" href="/study">{t('platform.cta')} <ArrowUpRight size={14} /></a></Reveal>
      </section>

      {/* ============ CHAPTERS ============ */}
      <section className="chapters" id="textbooks" aria-labelledby="books-title">
        <Reveal><h2 id="books-title"><GenText text={t('books.h2')} /></h2><p className="sub">{t('books.sub')}</p></Reveal>
        <div className="book-grid">{BOOKS.map((b, i) => <Reveal key={b.title} delay={i * 90}>
          <a className="book-card" href="/study">
            <div className="bk-top"><span>{t('chapter', { n: i + 1 })}</span><b>{b.level} · {b.paper}</b></div>
            <div className={`bk-art ${b.color}`}><div className="bk-sun" /><div className="bk-hill h1" /><div className="bk-hill h2" /><div className="bk-title bn" lang="bn">{b.title}</div></div>
            <div className="bk-foot"><span className="bn" lang="bn">{b.chapters}</span><span>{t('book.read')} <ArrowUpRight size={12} /></span></div>
          </a>
        </Reveal>)}</div>
      </section>

      {/* ============ FEATURES ============ */}
      <section className="features" aria-labelledby="feat-title">
        <Reveal className="feat-head"><h2 id="feat-title"><GenText text={t('feat.h2')} /></h2><p className="sub">{t('feat.sub')}</p><a className="btn dark" href="/study">{t('feat.cta')}</a></Reveal>
        <div className="feat-list">
          <Reveal className="feat" ><div className="feat-copy" id="roadmap"><span className="feat-icon"><BookOpen size={18} /></span><h3>{t('f1.h')}</h3><p>{t('f1.p')}</p><small>{t('f1.s')}</small></div><RoadmapMock /></Reveal>
          <Reveal className="feat rev"><div className="feat-copy"><span className="feat-icon"><MessageSquare size={18} /></span><h3>{t('f2.h')}</h3><p>{t('f2.p')}</p><small>{t('f2.s')}</small></div><ChatMock /></Reveal>
          <Reveal className="feat" ><div className="feat-copy" id="sources"><span className="feat-icon"><Search size={18} /></span><h3>{t('f3.h')}</h3><p>{t('f3.p')}</p><small>{t('f3.s')}</small></div><SourceMock /></Reveal>
          <Reveal className="feat rev"><div className="feat-copy"><span className="feat-icon"><Bookmark size={18} /></span><h3>{t('f4.h')}</h3><p>{t('f4.p')}</p><small>{t('f4.s')}</small></div><StatsMock /></Reveal>
        </div>
      </section>

      {/* ============ SKY SECTION ============ */}
      <section className="sky-section" aria-labelledby="sky-title">
        <div className="sky-clouds" aria-hidden="true"><i className="c1" /><i className="c2" /><i className="c3" /></div>
        <Sparkles />
        <Reveal><h2 id="sky-title"><GenText text={t('sky.h2')} /></h2><p className="sky-sub">{t('sky.sub')}</p></Reveal>
        <div className="sky-points"><Reveal><b>{t('sky1.b')}</b><span>{t('sky1.s')}</span></Reveal><Reveal delay={90}><b>{t('sky2.b')}</b><span>{t('sky2.s')}</span></Reveal><Reveal delay={180}><b>{t('sky3.b')}</b><span>{t('sky3.s')}</span></Reveal></div>
        <Reveal className="sky-card"><ChatMock /></Reveal>
      </section>

      {/* ============ WORD GRID ============ */}
      <section className="grid-section" id="grid" aria-labelledby="grid-title">
        <Reveal><h2 id="grid-title"><GenText text={t('grid.h2')} /></h2><p className="sub">{t('grid.sub')}</p></Reveal>
        <Reveal><WordSearch /></Reveal>
      </section>

      {/* ============ FINAL CTA ============ */}
      <section className="final" aria-labelledby="final-title">
        <Reveal className="final-copy">
          <h2 id="final-title"><GenText text={t('final.h2')} /></h2>
          <nav className="final-links" aria-label={t('final.aria')}><a href="#how-it-works">{t('final.ask')}</a><a href="#roadmap">{t('final.read')}</a><a href="#sources">{t('final.check')}</a><a href="#textbooks">{t('nav.books')}</a></nav>
          <div className="final-cols"><div><a href="/">{t('final.home')}</a><a href="/study">{t('final.study')}</a></div><div><span><Check size={12} /> {t('final.only')}</span><span><Languages size={12} /> {t('final.langs')}</span></div></div>
        </Reveal>
        <div className="final-card"><PixelFlower /><p>{t('final.card')}</p><a className="btn light" href="/study">{t('cta.start')}</a></div>
      </section>
    </main>
    <footer className="landing-footer"><span className="wordmark">Pathshala</span><span>{t('foot.tag')}</span><span>ওয়েবফন্ট- <a href="https://lipighor.com" target="_blank" rel="noreferrer">lipighor.com</a></span></footer>
  </div>;
}

function PixelFlower() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, x = c.getContext('2d')!; c.width = 48; c.height = 36;
    const px = (cx: number, cy: number, col: string) => { x.fillStyle = col; x.fillRect(cx, cy, 1, 1); };
    for (let yy = 0; yy < 36; yy++) for (let xx = 0; xx < 48; xx++) px(xx, yy, yy < 22 ? (yy % 2 ? '#4aa9ef' : '#3a9be8') : '#58b552');
    for (let i = 20; i < 36; i++) px(24, i, '#2d8a3e');
    for (let a = 0; a < 360; a += 30) { const r = 7; px(Math.round(24 + Math.cos(a * Math.PI / 180) * r), Math.round(14 + Math.sin(a * Math.PI / 180) * r), '#f5c82a'); px(Math.round(24 + Math.cos(a * Math.PI / 180) * (r - 2)), Math.round(14 + Math.sin(a * Math.PI / 180) * (r - 2)), '#f7e060'); }
    for (let yy = 11; yy <= 17; yy++) for (let xx = 21; xx <= 27; xx++) if ((xx - 24) ** 2 + (yy - 14) ** 2 <= 11) px(xx, yy, '#5a3a1c');
  }, []);
  return <canvas ref={ref} className="pixel-flower" aria-hidden="true" />;
}
