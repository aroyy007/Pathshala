import { useEffect, useRef } from 'react';
import { blobSprite, SKY } from './PixelScene';
import { useI18n } from './i18n';
import '@fontsource/pixelify-sans/500.css';
import '@fontsource/pixelify-sans/700.css';
import './notfound.css';

/* 404 — a pixel sky where a little student floats, follows the cursor, and pops pages when clicked. */

const hash = (x: number, y: number, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const BAYER = [[0, 2], [3, 1]];

/* ---------- pixel sprites (ASCII -> canvas, with a 1px dark outline) ---------- */
const PAL: Record<string, string> = {
  h: '#3b2417', H: '#5c3b27', s: '#f0c09a', d: '#d49a72', e: '#1d1d26', m: '#b5544a', k: '#1f1f29', K: '#363644',
  r: '#d43c3c', j: '#86aedb', J: '#5f86b5', w: '#f6f6f6', g: '#9aa0a6',
  p: '#fff7e0', L: '#c4bca4', b: '#7a5230', B: '#9a6f45', y: '#f2c230',
};
const BODY = [
  '......hhhhhhhh......',
  '.....hhHHHHhhhh.....',
  '.....hhhhhhhhhh.....',
  '.....hsssssssshh....',
  '.....hsessssesh.....',
  '.....hssssssssh.....',
  '......sssmmsss......',
  '.......ssssss.......',
  '.......ddssdd.......',
  'skkkkkkkkrrkkkkkkkks',
  '.kkkkkkkkrrkkkkkkkk.',
  '.....kkkkrrkkkk.....',
  '.....kkkkrrkkkk.....',
  '.....KkkkrrkkkK.....',
  '.....kkkkkkkkkk.....',
  '.....jjjjjjjjjj.....',
  '.....jjjjjjjjjj.....',
];
const LEGS_A = [
  '.....jjjj..jjjj.....', '.....jjjj..jjjj.....', '.....jjjj..jjjj.....', '.....JJJJ..JJJJ.....', '.....JJJJ..JJJJ.....',
  '....wwwww..wwwww....', '....wwwww..wwwww....', '....ggggg..ggggg....',
];
const LEGS_B = [
  '....jjjj....jjjj....', '....jjjj....jjjj....', '....jjjj....jjjj....', '....JJJJ....JJJJ....', '....JJJJ....JJJJ....',
  '...wwwww....wwwww...', '...wwwww....wwwww...', '...ggggg....ggggg...',
];
const PAGE = ['pppppp', 'pLLLLp', 'pppppp', 'pLLLLp', 'pppppp', 'pLLppp', 'pppppp', 'pppppp'];
const BOOK = ['bbbbbbbbbbb', 'bBBBBBBBBBb', 'bBBByyBBBBb', 'bBBBBBBBBBb', 'bBByyyyBBBb', 'bBBBBBBBBBb', 'bbbbbbbbbbb', '.ppppppppp.'];

function makeSprite(rows: string[]): HTMLCanvasElement {
  const w = rows[0].length + 2, h = rows.length + 2;
  const base = document.createElement('canvas'); base.width = w; base.height = h;
  const c = base.getContext('2d')!;
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') { c.fillStyle = PAL[ch]; c.fillRect(x + 1, y + 1, 1, 1); } }));
  const src = c.getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const o = out.getContext('2d')!; o.drawImage(base, 0, 0);
  o.fillStyle = '#14141c';
  const a = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) o.fillRect(x, y, 1, 1);
  return out;
}

const easeOutBounce = (x: number) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };

function PixelArrow() {
  // left arrow on a 13x13 grid: 3px shaft + a stair-stepped head
  const rects: [number, number][] = [];
  for (let x = 1; x <= 12; x++) for (let y = 5; y <= 7; y++) rects.push([x, y]);
  for (let y = 0; y <= 12; y++) { const x = Math.abs(y - 6); rects.push([x, y]); rects.push([x + 1, y]); }
  return <svg className="nf-arrow" viewBox="0 0 13 13" shapeRendering="crispEdges" aria-hidden="true">{rects.map(([x, y], i) => <rect key={i} x={x} y={y} width="1" height="1" />)}</svg>;
}

const STRIP = ['404', 'ERROR', 'Page not found', 'পাতা পাওয়া যায়নি'];
function Strip({ className }: { className: string }) {
  const items = Array.from({ length: 24 }, (_, i) => STRIP[i % STRIP.length]);
  return <div className={`nf-strip ${className}`} aria-hidden="true"><div className="nf-strip-track">{items.map((t, i) => <span key={i} className={`c${i % 4}`}>{t}</span>)}</div></div>;
}

export function NotFound() {
  const { t } = useI18n();
  const bg = useRef<HTMLCanvasElement>(null);
  const fg = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    document.title = t('nf.title');
    const meta = document.createElement('meta'); meta.name = 'robots'; meta.content = 'noindex'; document.head.appendChild(meta);
    return () => { meta.remove(); };
  }, []);

  useEffect(() => {
    const B = bg.current!, F = fg.current!, bctx = B.getContext('2d')!, fctx = F.getContext('2d')!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const spr = { a: makeSprite([...BODY, ...LEGS_A]), b: makeSprite([...BODY, ...LEGS_B]), page: makeSprite(PAGE), book: makeSprite(BOOK) };
    let w = 0, h = 0, k = 3, cyf = 0.47, hz = 0, sky: HTMLCanvasElement, clouds: HTMLCanvasElement[] = [];
    const ptr = { x: 0, y: 0, cx: -1, cy: -1 };
    const pos = { x: 0, y: 0 }; let rot = 0, spinStart = -10, t0 = -1, hover = false;
    type P = { x: number; y: number; vx: number; vy: number; c: string; life: number };
    let confetti: P[] = [];
    let raf = 0, last = 0, stopped = false;

    function build() {
      const cw = window.innerWidth, ch = window.innerHeight, px = cw < 700 ? 4 : 5;
      w = Math.ceil(cw / px); h = Math.ceil(ch / px); B.width = F.width = w; B.height = F.height = h;
      bctx.imageSmoothingEnabled = false; fctx.imageSmoothingEnabled = false;
      k = w < 150 ? 1.5 : 3; cyf = w < 150 ? 0.27 : 0.47; hz = Math.round(h * 0.84);
      sky = document.createElement('canvas'); sky.width = w; sky.height = h;
      const s = sky.getContext('2d')!;
      for (let y = 0; y < hz; y++) for (let x = 0; x < w; x++) {
        const lv = (y / hz) * (SKY.length - 1), base = Math.min(SKY.length - 2, Math.floor(lv)), f = lv - base;
        s.fillStyle = SKY[Math.min(SKY.length - 1, f * 4 > BAYER[y & 1][x & 1] + 0.5 ? base + 1 : base)]; s.fillRect(x, y, 1, 1);
      }
      // far tree line + meadow
      for (let x = 0; x < w; x++) { const hh = 3 + Math.round(hash(Math.floor(x / 3), 3) * 6); s.fillStyle = hash(x, 9) > 0.5 ? '#2f8a4a' : '#3da055'; s.fillRect(x, hz - hh + 2, 1, hh); }
      const G = ['#1f5e34', '#2b7a41', '#3f9a47', '#58b552', '#7ccf68'];
      for (let y = hz; y < h; y++) for (let x = 0; x < w; x++) {
        const d = (y - hz) / Math.max(1, h - hz), n = hash(x >> 1, y >> 1, 5) * 0.9 + hash(x, y, 8) * 0.25;
        s.fillStyle = G[Math.max(0, Math.min(4, Math.round((1 - d) * 3.2 + (n - 0.55) * 1.8)))]; s.fillRect(x, y, 1, 1);
      }
      for (let i = 0; i < w / 9; i++) { // little flowers
        const fx = Math.floor(hash(i, 1, 2) * w), fy = hz + 2 + Math.floor(hash(i, 2, 2) * (h - hz - 4));
        s.fillStyle = ['#ffd23f', '#ffffff', '#ff8fc9'][i % 3]; s.fillRect(fx, fy, 1, 1); s.fillStyle = '#2d8a3e'; s.fillRect(fx, fy + 1, 1, 1);
      }
      clouds = [0, 1, 2, 3].map(i => blobSprite(h * (0.1 + (i % 2) * 0.05), 60 + i, ['#a9dcf3', '#cdeefa', '#e8f8fd', '#ffffff'], 6, 0.58));
    }

    const spriteBox = () => ({ cx: w / 2 + pos.x, cy: h * cyf + pos.y, hw: 12 * k, hh: 15 * k });
    function draw(t: number) {
      if (t0 < 0 && document.documentElement.classList.contains('is-ready')) t0 = t;
      bctx.drawImage(sky, 0, 0);
      [[0.05, 0.3, 3.2, 0], [0.5, 0.16, 2.0, 1], [0.78, 0.4, 2.7, 2], [0.28, 0.1, 1.6, 3]].forEach(([fx, fy, sp, i]) => {
        const c = clouds[i as number], x = (((fx as number) * w + t * (sp as number) * 0.9) % (w + c.width)) - c.width;
        bctx.drawImage(c, Math.round(x), Math.round((fy as number) * hz - c.height / 2));
      });
      fctx.clearRect(0, 0, w, h);
      // follow the pointer gently
      pos.x += (ptr.x * w * 0.07 - pos.x) * 0.07; pos.y += (ptr.y * h * 0.06 - pos.y) * 0.07;
      const enter = t0 < 0 ? 0 : easeOutBounce(Math.min(1, (t - t0) / 1.3));
      const bob = Math.sin(t * 1.8) * 2.2;
      const tilt = ptr.x * 0.5 + ptr.y * 0.08 + Math.sin(t * 0.9) * 0.06;
      rot += (tilt - rot) * 0.08;
      const spin = Math.min(1, Math.max(0, (t - spinStart) / 0.9)), spinAngle = spin > 0 && spin < 1 ? (1 - Math.pow(1 - spin, 3)) * Math.PI * 2 : 0;
      const cx = w / 2 + pos.x, cy = h * cyf + pos.y + bob - (1 - enter) * h * 0.8;
      // ground shadow
      const sh = Math.max(0, 1 - (hz - cy) / h * 0.5), sw = Math.round(12 * k * (0.6 + 0.4 * sh));
      fctx.fillStyle = '#0b3d1f55'; fctx.fillRect(Math.round(cx - sw), hz + Math.round((h - hz) * 0.35), sw * 2, 2); fctx.fillRect(Math.round(cx - sw * 0.7), hz + Math.round((h - hz) * 0.35) + 2, Math.round(sw * 1.4), 1);
      const put = (img: HTMLCanvasElement, x: number, y: number, kk: number, r: number) => {
        fctx.save(); fctx.translate(Math.round(x), Math.round(y)); fctx.rotate(r);
        fctx.drawImage(img, -Math.round(img.width * kk / 2), -Math.round(img.height * kk / 2), img.width * kk, img.height * kk); fctx.restore();
      };
      // orbiting book + pages
      for (let i = 0; i < 5; i++) {
        const a = t * 0.7 + i * 1.256, ox = Math.cos(a) * w * (w < 150 ? 0.3 : 0.2), oy = Math.sin(a) * h * (w < 150 ? 0.1 : 0.2) - h * 0.02;
        put(i === 0 ? spr.book : spr.page, cx + ox + ptr.x * -6 * (i + 1) * 0.3, cy + oy, i === 0 ? 2 : 1.6, Math.sin(a * 2) * 0.6 + (i === 0 ? 0 : a * 0.3));
      }
      put(Math.floor(t * 3) % 2 ? spr.b : spr.a, cx, cy, k, rot + spinAngle);
      // confetti
      confetti = confetti.filter(p => p.life > 0);
      confetti.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life -= 1; fctx.fillStyle = p.c; fctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); });
      // twinkles
      for (let i = 0; i < 12; i++) { const px = hash(i, 1, 3) * w, py = hz + hash(i, 2, 3) * (h - hz) * 0.8; if (Math.sin(t * 2 + i * 1.7) > 0.8) { fctx.fillStyle = '#fff7b0'; fctx.fillRect(Math.round(px), Math.round(py), 1, 1); } }
    }

    function burst(t: number) {
      spinStart = t;
      const b = spriteBox();
      for (let i = 0; i < 46; i++) { const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3.2; confetti.push({ x: b.cx, y: b.cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, c: ['#ffd23f', '#ffffff', '#7ee0ff', '#ff8fc9', '#9be88b'][i % 5], life: 50 + Math.random() * 30 }); }
    }

    const onMove = (e: PointerEvent) => {
      ptr.x = (e.clientX / window.innerWidth - 0.5) * 2; ptr.y = (e.clientY / window.innerHeight - 0.5) * 2;
      const px = window.innerWidth / w, b = spriteBox(), mx = e.clientX / px, my = e.clientY / px;
      const over = Math.abs(mx - b.cx) < b.hw && Math.abs(my - b.cy) < b.hh;
      if (over !== hover) { hover = over; document.body.classList.toggle('nf-hover', over); }
    };
    const onDown = (e: PointerEvent) => {
      const px = window.innerWidth / w, b = spriteBox(), mx = e.clientX / px, my = e.clientY / px;
      if (Math.abs(mx - b.cx) < b.hw * 1.2 && Math.abs(my - b.cy) < b.hh * 1.2) burst(performance.now() / 1000);
    };
    const loop = (ts: number) => { if (stopped) return; raf = requestAnimationFrame(loop); if (ts - last < 48) return; last = ts; draw(ts / 1000); };
    build(); draw(0);
    if (!reduce) { raf = requestAnimationFrame(loop); window.addEventListener('pointermove', onMove); window.addEventListener('pointerdown', onDown); } else { t0 = 0; draw(2); }
    const onResize = () => { build(); draw(performance.now() / 1000); };
    window.addEventListener('resize', onResize);
    return () => { stopped = true; cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerdown', onDown); window.removeEventListener('resize', onResize); document.body.classList.remove('nf-hover'); };
  }, []);

  return <main className="nf" id="main">
    <canvas ref={bg} className="nf-canvas nf-bg" aria-hidden="true" />
    <Strip className="top" />
    <a className="nf-chip tr bn" href="/">{t('nf.back')}</a>
    <h1 className="nf-title"><span className="nf-word l">Error</span><span className="nf-word r">404<PixelArrow /></span></h1>
    <p className="nf-ghost l" aria-hidden="true">Page not<br />Found</p>
    <p className="nf-ghost r" aria-hidden="true">Page not<br />Found</p>
    <div className="nf-copy"><p className="nf-bn bn" lang="bn">এই পাতাটি খুঁজে পাওয়া যায়নি।</p><p className="bn">{t('nf.copy')}</p></div>
    <a className="nf-chip bl bn" href="/study">{t('nf.open')}</a>
    <Strip className="bottom" />
    <canvas ref={fg} className="nf-canvas nf-fg" aria-hidden="true" />
  </main>;
}
