import { useEffect, useRef } from 'react';

/* Procedural, animated pixel-art study meadow (clouds, trees, laptop, book, flower, ladybug).
   Drawn on a low-res canvas and scaled up with image-rendering: pixelated. */

type Ctx = CanvasRenderingContext2D;
const rng = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const hash = (x: number, y: number, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const R = (c: Ctx, x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };

export const SKY = ['#1679dc', '#2287e4', '#3396ea', '#4aa9ef', '#64baf3', '#82cbf6'];
const BAYER = [[0, 2], [3, 1]];

export function blobSprite(r: number, seed: number, tones: string[], lumps: number, flat = 1): HTMLCanvasElement {
  const rand = rng(seed);
  const W = Math.ceil(r * 2.6), H = Math.ceil(r * 2.6 * flat);
  const cv = mk(W, H), c = cv.getContext('2d')!;
  const cx = W / 2, cy = H / 2;
  const circles = Array.from({ length: lumps }, () => { const a = rand() * Math.PI * 2, d = rand() * r * 0.7; return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * flat, r: r * (0.35 + rand() * 0.4) }; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let inside = false;
    for (const k of circles) { const dx = x - k.x, dy = (y - k.y) / flat; if (dx * dx + dy * dy < k.r * k.r) { inside = true; break; } }
    if (!inside) continue;
    const nx = (x - cx) / r, ny = (y - cy) / (r * flat);
    const light = 0.55 - (nx * 0.25 + ny * 0.55) + (hash(x, y, seed) - 0.5) * 0.45;
    const t = Math.min(tones.length - 1, Math.max(0, Math.floor(light * tones.length)));
    c.fillStyle = tones[t]; c.fillRect(x, y, 1, 1);
  }
  return cv;
}

export function PixelScene({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, stopped = false, last = 0;
    let scene: ReturnType<typeof build> | null = null;

    function build(w: number, h: number) {
      const hz = Math.round(h * 0.56);
      const u = Math.max(0.8, h / 110);
      /* ---------- back layer: banded, dithered sky ---------- */
      const back = mk(w, h), b = back.getContext('2d')!;
      for (let y = 0; y < hz + 4; y++) for (let x = 0; x < w; x++) {
        const lv = (y / hz) * (SKY.length - 1), base = Math.min(SKY.length - 2, Math.floor(lv)), f = lv - base;
        const pick = f * 4 > BAYER[y & 1][x & 1] + 0.5 ? base + 1 : base;
        b.fillStyle = SKY[Math.min(SKY.length - 1, pick)]; b.fillRect(x, y, 1, 1);
      }
      /* ---------- front layer: skyline, ground, tree trunk, props ---------- */
      const front = mk(w, h), f = front.getContext('2d')!;
      // haze + skyline
      const sx0 = Math.round(w * (w < 500 ? 0.12 : 0.42)), sx1 = Math.round(w * (w < 500 ? 0.7 : 0.74)), rand = rng(7);
      for (let x = sx0; x < sx1;) {
        const bw = Math.round((5 + rand() * 7) * u * 0.8), bh = Math.round((8 + rand() * 18) * u);
        const col = rand() > 0.5 ? '#6e9fcc' : '#86b3d7';
        R(f, x, hz - bh, bw, bh + 2, col); R(f, x, hz - bh, bw, 1, '#a4c9e4');
        for (let wy = hz - bh + 3; wy < hz - 2; wy += 3) for (let wx = x + 1; wx < x + bw - 1; wx += 3) if (rand() > 0.35) R(f, wx, wy, 1, 1, '#c6def0');
        x += bw + Math.round(rand() * 2);
      }
      const tx = Math.round(w * (w < 500 ? 0.45 : 0.6)), th = Math.round(h * 0.34);
      R(f, tx - 3 * u, hz - th * 0.62, 6 * u, th * 0.62 + 2, '#7ea9cc'); R(f, tx - 2 * u, hz - th * 0.82, 4 * u, th * 0.2, '#93bdda');
      R(f, tx - u, hz - th * 0.95, 2 * u, th * 0.13, '#a9cbe3'); R(f, tx, hz - th, 1, th * 0.06, '#d8ecf8');
      for (let y = hz - th * 0.6; y < hz - 3; y += 3) R(f, tx - 2 * u, y, 4 * u, 1, '#b7d6ec');
      R(f, 0, hz - 6, w, 8, 'rgba(120,200,240,.35)');
      // far tree line
      for (let x = 0; x < w; x++) { const hh = 3 + Math.round(hash(Math.floor(x / 3), 3) * 5 * u * 0.6); R(f, x, hz - hh + 2, 1, hh, hash(x, 9) > 0.5 ? '#2f8a4a' : '#3da055'); }
      // ground
      const G = ['#1f5e34', '#2b7a41', '#3f9a47', '#58b552', '#7ccf68', '#9ddf78'];
      for (let y = hz; y < h; y++) {
        const d = (y - hz) / (h - hz);
        for (let x = 0; x < w; x++) {
          const n = hash(x >> 1, y >> 1, 5) * 0.9 + hash(x, y, 8) * 0.25;
          let t = (1 - d) * 4.3 - 0.35 + (n - 0.55) * 1.8;
          // sun-dappled patches
          t += Math.sin(x * 0.045 + y * 0.12) * 0.35;
          f.fillStyle = G[Math.max(0, Math.min(5, Math.round(t)))]; f.fillRect(x, y, 1, 1);
        }
      }
      // winding dirt path (left)
      for (let y = hz + 2; y < hz + (h - hz) * 0.42; y++) {
        const d = (y - hz) / ((h - hz) * 0.42);
        const cx = w * (0.06 + d * 0.3) + Math.sin(d * 5) * w * 0.03, half = (1.5 + d * 9) * u * 0.8;
        for (let x = Math.floor(cx - half); x < cx + half; x++) { const e = Math.abs(x - cx) / half; f.fillStyle = e > 0.82 ? '#8c6a45' : hash(x, y, 2) > 0.7 ? '#c8a272' : '#b88f5f'; f.fillRect(x, y, 1, 1); }
      }
      // bench
      const bx = Math.round(w * 0.1), by = hz + Math.round(h * 0.06);
      R(f, bx, by, 9 * u, 1.5 * u, '#6b4a2e'); R(f, bx, by - 3 * u, 9 * u, 1.2 * u, '#7e5937'); R(f, bx + u, by + 1.5 * u, u, 2 * u, '#4d3320'); R(f, bx + 8 * u, by + 1.5 * u, u, 2 * u, '#4d3320');
      // big right tree trunk
      const tcx = Math.round(w * 0.9), tw = Math.max(10, Math.round(w * 0.07));
      for (let y = 0; y < hz + h * 0.08; y++) { const flare = y > hz - 10 * u ? (y - (hz - 10 * u)) * 0.35 : 0; for (let x = Math.round(tcx - tw / 2 - flare); x < tcx + tw / 2 + flare; x++) { const e = (x - (tcx - tw / 2)) / tw; const v = hash(x >> 1, y >> 2, 11); f.fillStyle = e < 0.28 ? '#3b2a20' : e > 0.8 ? '#6a5040' : v > 0.7 ? '#5a4332' : '#4a3628'; f.fillRect(x, y, 1, 1); } }
      // left tree trunk
      const lx = Math.round(w * 0.17), ly = hz + 2;
      R(f, lx - u, ly - 8 * u, 2.4 * u, 12 * u, '#4a3628'); R(f, lx - u, ly - 8 * u, 0.8 * u, 12 * u, '#33261d');
      // foreground clover bushes + ragged cream edge
      const fr = rng(41);
      for (let i = 0; i < w * 0.55; i++) {
        const x = fr() * w, y = h * (0.8 + fr() * 0.2), rr = (1.5 + fr() * 3.5) * u * 0.55;
        const col = ['#173f26', '#1f5e34', '#2b7a41', '#3f9a47'][Math.floor(fr() * fr() * 4)];
        for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) if (dx * dx + dy * dy <= rr * rr) R(f, x + dx, y + dy, 1, 1, dy < -rr * 0.3 && fr() > 0.4 ? '#58b552' : col);
      }
      // laptop + book (on the grass, right of centre)
      const lcx = Math.round(w * (w < 500 ? 0.55 : 0.64)), lcy = Math.round(hz + (h - hz) * (w < 500 ? 0.8 : 0.52)), L = Math.max(0.9, u * 1.15);
      const sw = 32 * L, sh = 20 * L;
      R(f, lcx - sw / 2 - L, lcy - sh - 3 * L, sw + 2 * L, sh + 2 * L, '#4a5663');       // lid
      R(f, lcx - sw / 2, lcy - sh - 2 * L, sw, sh, '#cfe8f7');                           // screen base
      for (let y = 0; y < sh; y++) R(f, lcx - sw / 2, lcy - sh - 2 * L + y, sw, 1, y % 2 ? '#8ccdf4' : '#7cc4f1');
      R(f, lcx - sw / 2 - 5 * L, lcy - 2 * L, sw + 10 * L, 4 * L, '#aeb5bc');             // base
      R(f, lcx - sw / 2 - 5 * L, lcy - 2 * L, sw + 10 * L, L, '#d3d8dc');
      R(f, lcx - sw / 2 - 1 * L, lcy - 1 * L, sw + 2 * L, 2 * L, '#6f7881');
      for (let k = 0; k < sw + 2 * L; k += 2 * L) R(f, lcx - sw / 2 - L + k, lcy - 0.5 * L, L, L, '#454d55');
      const bkx = lcx + sw / 2 + 4 * L, bky = lcy + 1 * L;
      R(f, bkx, bky, 26 * L, 11 * L, '#6b4a2a'); R(f, bkx, bky, 26 * L, 1.5 * L, '#8b6a42'); R(f, bkx + 1.5 * L, bky + 2 * L, 22 * L, 7 * L, '#8a6a3c');
      for (let k = 0; k < 6; k++) R(f, bkx + 3 * L + k * 3.4 * L, bky + 9.5 * L, 1.4 * L, 2 * L, '#d9c39a');
      R(f, bkx + 6 * L, bky + 4 * L, 12 * L, L, '#d6b45a'); R(f, bkx + 8 * L, bky + 6 * L, 9 * L, L, '#d6b45a');
      R(f, bkx + 4 * L, bky - 1 * L, 15 * L, L, '#4a3a8c'); R(f, bkx + 18 * L, bky - 1 * L, 2 * L, L, '#c8c1f0'); // pen
      for (let x = 0; x < w; x++) { const edge = h - 5 - Math.floor(hash(x, 1) * 3); for (let y = edge; y < h; y++) if (hash(x, y, 4) < (y - edge + 1) / (h - edge + 1) * 1.15) R(f, x, y, 1, 1, '#f4f4ef'); }
      // sprites
      const leaf = ['#1c5a30', '#256d3a', '#2f8541', '#3fa04b', '#5cbf5c', '#8ee07e'];
      const sprites = {
        canopyBig: (w < 500 ? [0.14, 0.11, 0.1] : [0.2, 0.16, 0.14]).map((k, i) => blobSprite(h * k, 21 + i, leaf, 9 - i)),
        canopyLeft: blobSprite(h * 0.1, 24, leaf, 6),
        clouds: [0, 1, 2, 3].map(i => blobSprite(h * (0.1 + (i % 2) * 0.04), 60 + i, ['#a9dcf3', '#cdeefa', '#e8f8fd', '#ffffff'], 6, 0.58)),
      };
      return { w, h, hz, u, back, front, sprites, tcx, tw, lx, ly, lcx, lcy, L, sw, sh };
    }

    function draw(t: number) {
      const s = scene!; const { w, h, hz, u } = s;
      ctx.drawImage(s.back, 0, 0);
      // drifting clouds
      const cl = s.sprites.clouds;
      [[0.0, 0.34, 4.2, 0], [0.45, 0.2, 2.6, 1], [0.78, 0.42, 3.4, 2], [0.2, 0.12, 2.0, 3]].forEach(([fx, fy, sp, i]) => {
        const sp_ = cl[i as number]; const span = w + sp_.width;
        const x = ((fx as number) * w + t * (sp as number) * 0.9) % span - sp_.width;
        ctx.drawImage(sp_, Math.round(x), Math.round((fy as number) * hz - sp_.height / 2));
      });
      // birds
      for (let k = 0; k < 3; k++) {
        const bx = ((t * 7 + k * 40) % (w + 30)) - 15, by = hz * (0.2 + k * 0.07) + Math.sin(t * 1.4 + k) * 2, fl = Math.floor(t * 4 + k) % 2;
        R(ctx, bx, by + fl, 1, 1, '#1b3d63'); R(ctx, bx + 1, by + 1 - fl, 1, 1, '#1b3d63'); R(ctx, bx + 2, by + fl, 1, 1, '#1b3d63');
      }
      ctx.drawImage(s.front, 0, 0);
      // animated screen: moving cloud + blinking caret on laptop
      const sx = s.lcx - s.sw / 2, sy = s.lcy - s.sh - 2 * s.L;
      ctx.save(); ctx.beginPath(); ctx.rect(sx, sy, s.sw, s.sh); ctx.clip();
      const sc = s.sprites.clouds[1]; ctx.drawImage(sc, Math.round(sx + ((t * 3) % (s.sw + 20)) - 14), Math.round(sy + s.sh * 0.1), sc.width * 0.55, sc.height * 0.55);
      R(ctx, sx + 3 * s.L, sy + s.sh - 6 * s.L, 10 * s.L, s.L, '#ffffff'); R(ctx, sx + 3 * s.L, sy + s.sh - 4 * s.L, 7 * s.L, s.L, '#d7ecfa');
      if (Math.floor(t * 2) % 2) R(ctx, sx + 14 * s.L, sy + s.sh - 6 * s.L, s.L, s.L, '#2a5d9a');
      ctx.restore();
      // right-tree canopy sways
      const sw1 = Math.round(Math.sin(t * 0.7) * 1.2), sw2 = Math.round(Math.sin(t * 0.7 + 1) * 1.2);
      const cb = s.sprites.canopyBig;
      ctx.drawImage(cb[1], Math.round(s.tcx - cb[1].width * 0.85 + sw2), Math.round(-cb[1].height * 0.12));
      ctx.drawImage(cb[0], Math.round(s.tcx - cb[0].width * 0.3 + sw1), Math.round(-cb[0].height * 0.22));
      ctx.drawImage(cb[2], Math.round(s.tcx - cb[2].width * 0.95 + sw1), Math.round(h * 0.2 + sw2));
      const lc = s.sprites.canopyLeft; ctx.drawImage(lc, Math.round(s.lx - lc.width / 2 + sw2), Math.round(s.ly - 8 * u - lc.height * 0.62));
      // flower (sways)
      const fx = Math.round(w * 0.36), fy = Math.round(h * 0.86), sway = Math.sin(t * 1.2) * 1.5;
      for (let i = 0; i < 12 * u; i++) { const k = i / (12 * u); R(ctx, fx + sway * k * k * 3, fy - i, 1.2, 1, '#7be07a'); }
      const hx = fx + sway * 3, hy = fy - 12 * u;
      R(ctx, hx - 2 * u, hy - u, 4 * u, 2 * u, '#f2d233'); R(ctx, hx - u, hy - 2 * u, 2 * u, 4 * u, '#f7e060'); R(ctx, hx - 0.5 * u, hy - 0.5 * u, u, u, '#c98a1e');
      R(ctx, fx - 5 * u, fy - 5 * u, 5 * u, u, '#2d8a3e'); R(ctx, fx + 1, fy - 7 * u, 5 * u, u, '#3a9a49');
      // ladybug crawls
      const lbx = w * 0.5 + Math.sin(t * 0.25) * w * 0.05, lby = h * 0.93;
      R(ctx, lbx, lby, 3 * u, 2 * u, '#d9322c'); R(ctx, lbx + 3 * u * 0.7, lby, u, 2 * u, '#2a1a1a'); R(ctx, lbx + u, lby + u * 0.5, 1, 1, '#2a1a1a');
      // twinkles / pollen
      for (let k = 0; k < 14; k++) { const px = hash(k, 1, 3) * w, py = hz + hash(k, 2, 3) * (h - hz) * 0.8; if (Math.sin(t * 2 + k * 1.7) > 0.8) R(ctx, px, py, 1, 1, '#fff7b0'); }
    }

    function resize() {
      const parent = cv.parentElement!; const cw = parent.clientWidth, ch = parent.clientHeight;
      const px = cw < 700 ? 4 : 5; const w = Math.max(60, Math.ceil(cw / px)), h = Math.max(60, Math.ceil(ch / px));
      cv.width = w; cv.height = h; scene = build(w, h); draw(performance.now() / 1000);
    }
    function loop(ts: number) {
      if (stopped) return; raf = requestAnimationFrame(loop);
      if (ts - last < 90) return; last = ts; if (scene) draw(ts / 1000);
    }
    resize();
    const ro = new ResizeObserver(resize); ro.observe(cv.parentElement!);
    if (!reduce) raf = requestAnimationFrame(loop);
    return () => { stopped = true; cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
