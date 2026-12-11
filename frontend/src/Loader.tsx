import { useEffect, useMemo, useRef, useState } from 'react';
import './loader.css';

/* Full-screen pixel loader: a sprout grows as the page (fonts + assets) loads, blooms at 100%,
   then the screen dissolves away in pixel blocks. Matches the pixel meadow hero. */

const W = 72, H = 44, GROUND = 33;
const COLS = 14, ROWS = 9;
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

function drawSprout(ctx: CanvasRenderingContext2D, t: number, p: number) {
  ctx.clearRect(0, 0, W, H);
  const px = (x: number, y: number, c: string, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // meadow strip
  const G = ['#1f5e34', '#2b7a41', '#3f9a47', '#58b552', '#7ccf68'];
  for (let y = GROUND; y < H; y++) for (let x = 0; x < W; x++) {
    const d = (y - GROUND) / (H - GROUND), n = hash(x >> 1, y);
    px(x, y, G[Math.max(0, Math.min(4, Math.round((1 - d) * 3.2 + (n - 0.5) * 1.8)))]);
  }
  // soil mound
  for (let x = 28; x <= 44; x++) { const hh = Math.round(3 - Math.abs(x - 36) / 6); for (let k = 0; k < hh; k++) px(x, GROUND - k, '#7a5636'); }
  // little book beside the sprout
  px(10, GROUND - 3, '#6b4a2a', 12, 4); px(10, GROUND - 3, '#8b6a42', 12, 1); px(11, GROUND - 2, '#d9c39a', 10, 2); px(15, GROUND - 2, '#6b4a2a', 1, 2);
  // growth
  const e = (v: number) => Math.min(1, Math.max(0, v));
  const stem = Math.round(e(p / 78) * 21);
  const sway = Math.sin(t * 1.6) * Math.min(1.4, stem / 14);
  for (let i = 0; i < stem; i++) { const k = i / 21; px(36 + sway * k * k * 2, GROUND - 3 - i, i % 5 === 0 ? '#5ccf6a' : '#3fbf55'); }
  const topX = 36 + sway * 2, topY = GROUND - 3 - stem;
  // leaves
  const leaf = (dir: number, at: number, size: number, p0: number) => {
    const s = Math.round(e((p - p0) / 22) * size); if (s <= 0) return;
    for (let k = 0; k < s; k++) { px(36 + dir * (1 + k) + sway * 0.5, GROUND - 3 - at - Math.floor(k / 2), k < s - 1 ? '#58d36a' : '#9be88b'); px(36 + dir * (1 + k) + sway * 0.5, GROUND - 2 - at - Math.floor(k / 2), '#2f9a46'); }
  };
  leaf(-1, 7, 7, 30); leaf(1, 12, 8, 46); leaf(-1, 16, 5, 60);
  // flower blooms near 100%
  const bloom = e((p - 82) / 18);
  if (bloom > 0) {
    const r = Math.round(1 + bloom * 4);
    for (let a = 0; a < 360; a += 45) { const rr = r + (a % 90 ? 0 : 1); px(topX + Math.cos(a * Math.PI / 180) * rr, topY + Math.sin(a * Math.PI / 180) * rr - 1, bloom > 0.6 ? '#f5c82a' : '#f7e060', 1.4, 1.4); }
    px(topX - 1, topY - 2, '#7a4a1c', 3, 3); px(topX, topY - 1, '#c98a1e');
    if (bloom >= 1) for (let k = 0; k < 4; k++) { const a = t * 2 + k * 1.6; if (Math.sin(a * 3) > 0.2) px(topX + Math.cos(a) * 9, topY + Math.sin(a) * 7, '#fff7b0'); }
  } else px(topX - 1, topY - 1, '#9be88b', 2, 2);
}

export function Loader({ onDone }: { onDone?: () => void }) {
  const seen = useMemo(() => { try { return sessionStorage.getItem('pathshala-loaded') === '1'; } catch { return false; } }, []);
  const reduce = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const [pct, setPct] = useState(0);
  const [phase, setPhase] = useState<'load' | 'exit' | 'gone'>('load');
  const canvas = useRef<HTMLCanvasElement>(null);
  const progress = useRef(0);
  const cells = useMemo(() => Array.from({ length: COLS * ROWS }, (_, i) => {
    const x = i % COLS, y = Math.floor(i / COLS);
    return { delay: Math.round((hash(x, y) * 0.55 + (x + y) / (COLS + ROWS) * 0.35) * 1000), tone: y / (ROWS - 1) };
  }), []);

  useEffect(() => {
    const minMs = reduce ? 250 : seen ? 800 : 1700, start = performance.now();
    let fontsOk = false, pageOk = document.readyState === 'complete';
    document.fonts?.ready.then(() => { fontsOk = true; }).catch(() => { fontsOk = true; });
    if (!pageOk) window.addEventListener('load', () => { pageOk = true; }, { once: true });
    const failsafe = setTimeout(() => { fontsOk = true; pageOk = true; }, 6000);
    let raf = 0, last = 0, finished = false;
    const tick = (now: number) => {
      const elapsed = now - start;
      const ready = fontsOk && pageOk;
      // eases toward 88% while loading, then runs to 100% once everything is ready and the minimum time passed
      const soft = 88 * (1 - Math.exp(-elapsed / (minMs * 0.55)));
      const target = ready && elapsed >= minMs ? 100 : Math.min(soft, 92);
      progress.current += (target - progress.current) * (target === 100 ? 0.14 : 0.08);
      if (target === 100 && progress.current > 99.4) progress.current = 100;
      if (now - last > 66) { last = now; setPct(Math.round(progress.current)); if (canvas.current) drawSprout(canvas.current.getContext('2d')!, now / 1000, progress.current); }
      if (progress.current >= 100 && !finished) { finished = true; setTimeout(() => setPhase('exit'), reduce ? 0 : 450); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); clearTimeout(failsafe); };
  }, [reduce, seen]);

  useEffect(() => {
    if (phase !== 'exit') return;
    const root = document.documentElement;
    root.classList.remove('is-loading'); root.classList.add('is-ready');
    try { sessionStorage.setItem('pathshala-loaded', '1'); } catch { /* storage unavailable */ }
    const t = setTimeout(() => { setPhase('gone'); onDone?.(); }, reduce ? 250 : 1250);
    return () => clearTimeout(t);
  }, [phase, reduce, onDone]);

  if (phase === 'gone') return null;
  const segs = 12, filled = Math.round((pct / 100) * segs);
  return <div className={`loader${phase === 'exit' ? ' exit' : ''}`} role="status" aria-live="polite" aria-label="Loading Pathshala">
    <div className="loader-cells" aria-hidden="true">{cells.map((c, i) => <i key={i} style={{ transitionDelay: `${c.delay}ms`, ['--tone' as string]: c.tone }} />)}</div>
    <div className="loader-clouds" aria-hidden="true"><i /><i /><i /></div>
    <div className="loader-center">
      <canvas ref={canvas} width={W} height={H} className="loader-canvas" aria-hidden="true" />
      <div className="loader-word"><span className="loader-brand">Pathshala</span><span className="loader-bn" lang="bn">পাঠশালা</span></div>
      <div className="loader-bar" aria-hidden="true">{Array.from({ length: segs }, (_, i) => <i key={i} className={i < filled ? 'on' : ''} />)}</div>
      <p className="loader-pct" aria-hidden="true">{pct}%</p>
    </div>
  </div>;
}
