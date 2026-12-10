// Canvas board: draws a level with glowing light and handles taps.
import { trace, costOf, clonePieces, pieceAt } from './core/beam.js';

export const HEX = ['#6b7a99', '#ff4d5e', '#47ff8e', '#ffd93d', '#4f8dff', '#ff5cf4', '#3dfff0', '#fff4dc'];
export const NAMES = ['none', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
const TAU = Math.PI * 2;

export class Board {
  constructor(canvas, opts = {}) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.opts = opts;
    this.tool = null; // 'M' | 'H' when placing from the satchel
    this.hover = null;
    this.t = 0;
    this.burst = [];
    this.solvedAt = -1;
    this.history = [];
    canvas.addEventListener('pointerdown', (e) => this.tap(e));
    canvas.addEventListener('pointermove', (e) => { this.hover = this.cell(e); });
    canvas.addEventListener('pointerleave', () => { this.hover = null; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.loop = this.loop.bind(this);
    this.alive = true;
    requestAnimationFrame(this.loop);
  }
  destroy() { this.alive = false; }

  setLevel(L, pieces) {
    this.L = L;
    this.ps = clonePieces(pieces || L.pieces);
    for (const p of this.ps) p.da = this.angleOf(p);
    this.history = [];
    this.solvedAt = -1;
    this.recompute(true);
  }
  angleOf(p) { return p.k === 'S' ? p.s * Math.PI / 2 : (p.k === 'M' || p.k === 'H') ? (p.s ? Math.PI / 2 : 0) : 0; }

  recompute(silent) {
    const wasSolved = this.res?.solved;
    this.res = trace(this.L, this.ps);
    this.cost = costOf(this.L, this.ps);
    if (this.res.solved && !wasSolved && !silent) this.celebrate();
    if (!this.res.solved) this.solvedAt = -1;
    this.opts.onChange?.(this);
  }
  used(k) { return this.ps.filter((p) => p.placed && p.k === k).length; }
  left(k) { return (k === 'M' ? this.L.invM : this.L.invH) - this.used(k); }

  push() { this.history.push(clonePieces(this.ps)); if (this.history.length > 200) this.history.shift(); }
  undo() {
    const prev = this.history.pop();
    if (!prev) return;
    const da = new Map(this.ps.map((p) => [p.x + ',' + p.y, p.da]));
    this.ps = prev;
    for (const p of this.ps) p.da = da.get(p.x + ',' + p.y) ?? this.angleOf(p);
    this.recompute();
  }
  reset() { this.push(); const da = new Map(this.ps.map((p) => [p.x + ',' + p.y, p.da])); this.ps = clonePieces(this.L.pieces); for (const p of this.ps) p.da = da.get(p.x + ',' + p.y) ?? this.angleOf(p); this.recompute(); }
  loadSolution(pieces) { this.push(); const da = new Map(this.ps.map((p) => [p.x + ',' + p.y, p.da])); this.ps = clonePieces(pieces); for (const p of this.ps) p.da = da.get(p.x + ',' + p.y) ?? this.angleOf(p); this.recompute(); }

  layout() {
    const r = this.c.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (this.c.width !== W || this.c.height !== H) { this.c.width = W; this.c.height = H; }
    if (!this.L) return;
    const pad = 14 * dpr;
    this.T = Math.floor(Math.min((W - pad * 2) / this.L.w, (H - pad * 2) / this.L.h));
    this.ox = Math.round((W - this.T * this.L.w) / 2);
    this.oy = Math.round((H - this.T * this.L.h) / 2);
    this.dpr = dpr;
  }
  cell(e) {
    if (!this.L) return null;
    const r = this.c.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) * this.dpr - this.ox) / this.T);
    const y = Math.floor(((e.clientY - r.top) * this.dpr - this.oy) / this.T);
    return x >= 0 && y >= 0 && x < this.L.w && y < this.L.h ? { x, y } : null;
  }

  tap(e) {
    const c = this.cell(e);
    if (!c) return;
    if (this.opts.onTap) { this.opts.onTap(c, e); return; }
    if (this.opts.readOnly) return;
    this.act(c.x, c.y, e.button === 2);
  }
  act(x, y, back = false) {
    const i = pieceAt(this.ps, x, y);
    const p = this.ps[i];
    if (p) {
      if (p.placed) {
        this.push();
        if (back || p.s === 1) this.ps.splice(i, 1); else p.s = 1;
      } else if (p.turns) {
        this.push();
        if (p.k === 'S') p.s = (p.s + (back ? 3 : 1)) % 4;
        else p.s ^= 1;
      } else { this.shake = { x, y, t: this.t }; return; }
      this.recompute();
      this.opts.onMove?.();
      return;
    }
    if (this.L.tiles[y * this.L.w + x] !== '.') return;
    let k = this.tool;
    if (!k || this.left(k) <= 0) k = this.left('M') > 0 ? 'M' : this.left('H') > 0 ? 'H' : null;
    if (!k) return;
    this.push();
    this.ps.push({ k, x, y, s: 0, color: 0, turns: true, placed: true, da: 0, born: this.t });
    this.recompute();
    this.opts.onMove?.();
  }

  celebrate() {
    this.solvedAt = this.t;
    for (const tg of this.res.targets) {
      const p = tg.piece;
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * TAU, v = 0.02 + Math.random() * 0.05;
        this.burst.push({ x: p.x + 0.5, y: p.y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, col: HEX[p.color] });
      }
    }
  }

  loop(ts) {
    if (!this.alive) return;
    const now = ts / 1000;
    const dt = Math.min(0.05, now - (this.last ?? now));
    this.last = now;
    this.t += dt;
    if (this.L) this.draw(dt);
    requestAnimationFrame(this.loop);
  }

  px(v) { return v * this.T; }
  draw(dt) {
    this.layout();
    const { g, L, T, ox, oy } = this;
    const W = this.c.width, H = this.c.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.translate(ox, oy);
    // tiles
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const t = L.tiles[y * L.w + x], X = x * T, Y = y * T;
      if (t === '.') {
        const grd = g.createLinearGradient(X, Y, X, Y + T);
        grd.addColorStop(0, '#22345a'); grd.addColorStop(1, '#1a2948');
        g.fillStyle = grd; rr(g, X + T * 0.04, Y + T * 0.04, T * 0.92, T * 0.92, T * 0.14); g.fill();
        g.strokeStyle = 'rgba(140,170,230,0.10)'; g.lineWidth = Math.max(1, T * 0.02); g.stroke();
      } else if (t === '#') {
        g.fillStyle = '#2a2233'; rr(g, X + T * 0.04, Y + T * 0.04, T * 0.92, T * 0.92, T * 0.14); g.fill();
        g.fillStyle = '#4b3d52';
        g.beginPath(); g.moveTo(X + T * 0.2, Y + T * 0.78); g.lineTo(X + T * 0.38, Y + T * 0.3); g.lineTo(X + T * 0.55, Y + T * 0.5); g.lineTo(X + T * 0.68, Y + T * 0.26); g.lineTo(X + T * 0.82, Y + T * 0.78); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.moveTo(X + T * 0.38, Y + T * 0.3); g.lineTo(X + T * 0.45, Y + T * 0.42); g.lineTo(X + T * 0.33, Y + T * 0.45); g.closePath(); g.fill();
      } else {
        g.fillStyle = '#0d2142'; rr(g, X + T * 0.04, Y + T * 0.04, T * 0.92, T * 0.92, T * 0.14); g.fill();
        g.strokeStyle = 'rgba(90,160,255,0.35)'; g.lineWidth = Math.max(1, T * 0.03);
        for (let k = 0; k < 3; k++) {
          const yy = Y + T * (0.3 + k * 0.2), ph = this.t * 1.6 + x + k * 1.3;
          g.beginPath();
          for (let s = 0; s <= 8; s++) { const xx = X + T * (0.18 + s * 0.08); g[s ? 'lineTo' : 'moveTo'](xx, yy + Math.sin(ph + s * 0.9) * T * 0.03); }
          g.stroke();
        }
      }
    }
    // hover hint
    if (this.hover && !this.opts.readOnly) {
      const { x, y } = this.hover;
      const i = pieceAt(this.ps, x, y);
      const p = this.ps[i];
      const can = this.opts.onTap || (p ? p.turns : L.tiles[y * L.w + x] === '.' && (this.left('M') > 0 || this.left('H') > 0));
      if (can) { g.strokeStyle = 'rgba(255,214,140,0.55)'; g.lineWidth = Math.max(1.5, T * 0.035); rr(g, x * T + T * 0.06, y * T + T * 0.06, T * 0.88, T * 0.88, T * 0.13); g.stroke(); }
    }
    this.drawBeams();
    for (const p of this.ps) this.drawPiece(p, dt);
    // burst
    g.globalCompositeOperation = 'lighter';
    this.burst = this.burst.filter((b) => (b.life -= dt * 0.9) > 0);
    for (const b of this.burst) {
      b.x += b.vx; b.y += b.vy; b.vx *= 0.97; b.vy *= 0.97;
      g.fillStyle = b.col; g.globalAlpha = b.life;
      g.beginPath(); g.arc(b.x * T, b.y * T, T * 0.05 * b.life + 1, 0, TAU); g.fill();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  drawBeams() {
    const { g, T } = this;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const pass of [0, 1, 2]) {
      for (const s of this.res.segments) {
        const col = HEX[s.m & 7];
        const x0 = (s.x0 + 0.5) * T, y0 = (s.y0 + 0.5) * T, x1 = (s.x1 + 0.5) * T, y1 = (s.y1 + 0.5) * T;
        g.strokeStyle = col;
        if (pass === 0) { g.globalAlpha = 0.16; g.lineWidth = T * 0.34; }
        else if (pass === 1) { g.globalAlpha = 0.5; g.lineWidth = T * 0.11; }
        else { g.globalAlpha = 0.95; g.lineWidth = T * 0.035; g.strokeStyle = '#fff'; }
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      }
    }
    // flowing sparks along the light
    g.globalAlpha = 0.9;
    for (const s of this.res.segments) {
      const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
      if (len < 0.05) continue;
      g.fillStyle = HEX[s.m & 7];
      for (let d = (this.t * 2.2) % 0.5; d < len; d += 0.5) {
        const f = d / len;
        g.beginPath(); g.arc((s.x0 + (s.x1 - s.x0) * f + 0.5) * T, (s.y0 + (s.y1 - s.y0) * f + 0.5) * T, T * 0.035, 0, TAU); g.fill();
      }
    }
    g.restore();
  }

  drawPiece(p, dt) {
    const { g, T } = this;
    const target = this.angleOf(p);
    // ease the displayed angle toward the real one, keeping the spin direction
    let diff = target - p.da;
    while (diff > Math.PI) diff -= TAU; while (diff < -Math.PI) diff += TAU;
    if (p.k === 'M' || p.k === 'H') { diff = target - (p.da % Math.PI + Math.PI) % Math.PI; if (diff > Math.PI / 2) diff -= Math.PI; if (diff < -Math.PI / 2) diff += Math.PI; }
    p.da += diff * Math.min(1, dt * 14);
    let cx = (p.x + 0.5) * T, cy = (p.y + 0.5) * T;
    if (this.shake && this.shake.x === p.x && this.shake.y === p.y && this.t - this.shake.t < 0.3) cx += Math.sin((this.t - this.shake.t) * 60) * T * 0.04;
    const pop = p.born != null ? Math.min(1, (this.t - p.born) * 6) : 1;
    g.save(); g.translate(cx, cy); g.scale(pop, pop);
    if (p.turns && !p.placed) {
      g.strokeStyle = 'rgba(255,210,122,0.55)'; g.lineWidth = Math.max(1, T * 0.025);
      g.setLineDash([T * 0.06, T * 0.05]); g.lineDashOffset = -this.t * T * 0.1;
      g.beginPath(); g.arc(0, 0, T * 0.42, 0, TAU); g.stroke(); g.setLineDash([]);
    }
    if (p.placed) { g.strokeStyle = 'rgba(143,230,255,0.5)'; g.lineWidth = Math.max(1, T * 0.025); rr(g, -T * 0.42, -T * 0.42, T * 0.84, T * 0.84, T * 0.12); g.stroke(); }
    switch (p.k) {
      case 'S': {
        g.rotate(p.da);
        g.fillStyle = '#c99a4a'; g.beginPath(); g.moveTo(-T * 0.1, -T * 0.1); g.lineTo(-T * 0.08, -T * 0.4); g.lineTo(T * 0.08, -T * 0.4); g.lineTo(T * 0.1, -T * 0.1); g.closePath(); g.fill();
        g.fillStyle = '#3d2c17'; g.beginPath(); g.arc(0, 0, T * 0.27, 0, TAU); g.fill();
        g.fillStyle = '#e2b765'; g.beginPath(); g.arc(0, 0, T * 0.23, 0, TAU); g.fill();
        g.shadowColor = HEX[p.color]; g.shadowBlur = T * 0.4;
        g.fillStyle = HEX[p.color]; g.beginPath(); g.arc(0, 0, T * 0.14 * (1 + Math.sin(this.t * 4) * 0.06), 0, TAU); g.fill();
        g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(-T * 0.04, -T * 0.04, T * 0.04, 0, TAU); g.fill();
        break;
      }
      case 'M': case 'H': {
        g.rotate(p.da - Math.PI / 4);
        const half = p.k === 'H';
        g.fillStyle = 'rgba(0,0,0,0.35)'; rr(g, -T * 0.36, -T * 0.06 + T * 0.03, T * 0.72, T * 0.12, T * 0.05); g.fill();
        const grd = g.createLinearGradient(0, -T * 0.06, 0, T * 0.06);
        if (half) { grd.addColorStop(0, 'rgba(160,240,255,0.95)'); grd.addColorStop(1, 'rgba(60,170,220,0.65)'); }
        else { grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.5, '#b9c6dc'); grd.addColorStop(1, '#6d7c99'); }
        g.fillStyle = grd; rr(g, -T * 0.36, -T * 0.055, T * 0.72, T * 0.11, T * 0.05); g.fill();
        if (half) { g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = Math.max(1, T * 0.015); g.setLineDash([T * 0.05, T * 0.04]); g.beginPath(); g.moveTo(-T * 0.32, 0); g.lineTo(T * 0.32, 0); g.stroke(); g.setLineDash([]); }
        g.fillStyle = '#8a6a3a'; g.beginPath(); g.arc(0, 0, T * 0.05, 0, TAU); g.fill();
        break;
      }
      case 'F': {
        g.fillStyle = HEX[p.color]; g.globalAlpha = 0.45; rr(g, -T * 0.25, -T * 0.32, T * 0.5, T * 0.64, T * 0.06); g.fill();
        g.globalAlpha = 1; g.strokeStyle = HEX[p.color]; g.lineWidth = Math.max(1.5, T * 0.035); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = Math.max(1, T * 0.02); g.beginPath(); g.moveTo(-T * 0.15, -T * 0.2); g.lineTo(-T * 0.15, T * 0.05); g.stroke();
        break;
      }
      case 'P': {
        const grd = g.createLinearGradient(-T * 0.3, 0, T * 0.3, 0);
        grd.addColorStop(0, 'rgba(255,90,110,0.85)'); grd.addColorStop(0.5, 'rgba(110,255,160,0.85)'); grd.addColorStop(1, 'rgba(90,150,255,0.85)');
        g.fillStyle = grd; g.beginPath(); g.moveTo(0, -T * 0.32); g.lineTo(T * 0.3, T * 0.24); g.lineTo(-T * 0.3, T * 0.24); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(1, T * 0.025); g.stroke();
        break;
      }
      case 'T': {
        const tg = this.res.targets.find((t) => t.piece === p) || this.res.targets.find((t) => t.piece.x === p.x && t.piece.y === p.y);
        const lit = tg?.ok, got = tg?.got || 0;
        const glow = lit ? 1 : 0.25;
        g.rotate(Math.sin(this.t * 1.5 + p.x) * 0.06);
        if (lit) { g.shadowColor = HEX[p.color]; g.shadowBlur = T * 0.5; }
        g.fillStyle = HEX[p.color]; g.globalAlpha = 0.25 + glow * 0.7;
        g.beginPath(); g.moveTo(0, -T * 0.36); g.lineTo(T * 0.22, -T * 0.06); g.lineTo(0, T * 0.36); g.lineTo(-T * 0.22, -T * 0.06); g.closePath(); g.fill();
        g.shadowBlur = 0; g.globalAlpha = 1;
        g.strokeStyle = HEX[p.color]; g.lineWidth = Math.max(1.5, T * 0.035); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = Math.max(1, T * 0.018);
        g.beginPath(); g.moveTo(-T * 0.22, -T * 0.06); g.lineTo(T * 0.22, -T * 0.06); g.moveTo(0, -T * 0.36); g.lineTo(0, T * 0.36); g.stroke();
        if (got && !lit) { // wrong colour arriving: show what it got
          g.fillStyle = HEX[got]; g.beginPath(); g.arc(T * 0.27, -T * 0.27, T * 0.08, 0, TAU); g.fill();
          g.strokeStyle = '#0b1530'; g.lineWidth = Math.max(1, T * 0.02); g.stroke();
        }
        if (lit) {
          g.globalCompositeOperation = 'lighter'; g.strokeStyle = HEX[p.color]; g.globalAlpha = 0.5; g.lineWidth = Math.max(1, T * 0.02);
          for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + this.t * 0.6; g.beginPath(); g.moveTo(Math.cos(a) * T * 0.4, Math.sin(a) * T * 0.4); g.lineTo(Math.cos(a) * T * 0.48, Math.sin(a) * T * 0.48); g.stroke(); }
          g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        }
        break;
      }
    }
    g.restore();
  }
}

export function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// Small static thumbnail for lists.
export function thumb(L, size = 120) {
  const c = document.createElement('canvas');
  const T = Math.floor(size / Math.max(L.w, L.h));
  c.width = T * L.w; c.height = T * L.h;
  const g = c.getContext('2d');
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const t = L.tiles[y * L.w + x];
    g.fillStyle = t === '.' ? '#22345a' : t === '#' ? '#3a2f44' : '#0d2142';
    g.fillRect(x * T + 1, y * T + 1, T - 2, T - 2);
  }
  const res = trace(L, L.pieces);
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (const s of res.segments) { g.strokeStyle = HEX[s.m & 7]; g.lineWidth = Math.max(1.5, T * 0.12); g.globalAlpha = 0.8; g.beginPath(); g.moveTo((s.x0 + 0.5) * T, (s.y0 + 0.5) * T); g.lineTo((s.x1 + 0.5) * T, (s.y1 + 0.5) * T); g.stroke(); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  for (const p of L.pieces) {
    const cx = (p.x + 0.5) * T, cy = (p.y + 0.5) * T;
    g.fillStyle = p.k === 'M' || p.k === 'H' ? '#c9d4e8' : p.k === 'P' ? '#cbb8ff' : HEX[p.color] || '#fff';
    if (p.k === 'T') { g.beginPath(); g.moveTo(cx, cy - T * 0.35); g.lineTo(cx + T * 0.22, cy); g.lineTo(cx, cy + T * 0.35); g.lineTo(cx - T * 0.22, cy); g.fill(); }
    else if (p.k === 'M' || p.k === 'H') { g.strokeStyle = g.fillStyle; g.lineWidth = Math.max(1.5, T * 0.12); g.beginPath(); const s = p.s ? 1 : -1; g.moveTo(cx - T * 0.3, cy - s * T * 0.3); g.lineTo(cx + T * 0.3, cy + s * T * 0.3); g.stroke(); }
    else { g.beginPath(); g.arc(cx, cy, T * 0.22, 0, TAU); g.fill(); }
  }
  return c;
}
