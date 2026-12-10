// Procedural level generator: builds a solved island, then scrambles it.
// Every generated level is solvable by construction (its pre-scramble state solves it).
import { simulate, COLOR_BITS, BITS_NAME, DX, DY, clonePieces } from './sim.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

/**
 * opts: { w, h, sources: n, colors: ['W','R',..], mirrors, splitters, prisms, filters, rocks, inv, rotSources, targetsMin }
 */
export function generate(seed, o) {
  const r = rng(seed);
  const { w, h } = o;
  // island outline: water at some corners
  const tiles = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) {
      const edge = (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
      row += edge && r() < 0.7 ? '~' : r() < (o.rocks ?? 0.06) ? '#' : '.';
    }
    tiles.push(row);
  }
  const occ = new Set();
  const key = (x, y) => y * w + x;
  const floor = (x, y) => tiles[y]?.[x] === '.';
  const pieces = [];
  // sources on the rim, facing inward
  for (let i = 0; i < o.sources; i++) {
    for (let tries = 0; tries < 50; tries++) {
      const side = Math.floor(r() * 4);
      const x = side === 1 ? w - 1 : side === 3 ? 0 : 1 + Math.floor(r() * (w - 2));
      const y = side === 0 ? 0 : side === 2 ? h - 1 : 1 + Math.floor(r() * (h - 2));
      if (!floor(x, y) || occ.has(key(x, y))) continue;
      const d = (side + 2) % 4;
      if (!floor(x + DX[d], y + DY[d])) continue;
      pieces.push({ t: 'src', x, y, d, c: pick(r, o.colors) });
      occ.add(key(x, y));
      break;
    }
  }
  const place = (t, extra = {}) => {
    for (let tries = 0; tries < 80; tries++) {
      const x = 1 + Math.floor(r() * (w - 2)), y = 1 + Math.floor(r() * (h - 2));
      if (!floor(x, y) || occ.has(key(x, y))) continue;
      pieces.push({ t, x, y, ...extra }); occ.add(key(x, y)); return true;
    }
    return false;
  };
  // put pieces where beams actually pass, so they matter
  const onBeam = (t, extra) => {
    const sim = simulate({ w, h, tiles }, pieces);
    const cells = [];
    for (const s of sim.segments) {
      const n = Math.max(Math.abs(s.x1 - s.x0), Math.abs(s.y1 - s.y0));
      for (let i = 1; i <= Math.floor(n); i++) {
        const x = Math.round(s.x0 + ((s.x1 - s.x0) * i) / n), y = Math.round(s.y0 + ((s.y1 - s.y0) * i) / n);
        if (floor(x, y) && !occ.has(key(x, y)) && x > 0 && y > 0 && x < w - 1 && y < h - 1) cells.push([x, y]);
      }
    }
    if (!cells.length) return place(t, extra);
    const [x, y] = pick(r, cells);
    pieces.push({ t, x, y, ...extra }); occ.add(key(x, y)); return true;
  };
  const seq = [];
  for (let i = 0; i < (o.prisms || 0); i++) seq.push(['prism', {}]);
  for (let i = 0; i < (o.mirrors || 0); i++) seq.push(['mir', () => ({ o: r() < 0.5 ? 0 : 1 })]);
  for (let i = 0; i < (o.splitters || 0); i++) seq.push(['split', () => ({ o: r() < 0.5 ? 0 : 1 })]);
  for (let i = 0; i < (o.filters || 0); i++) seq.push(['filter', () => ({ c: pick(r, ['R', 'G', 'B', 'Y', 'C', 'M']) })]);
  // shuffle but keep prisms first-ish so colours fan out early
  for (let i = seq.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); if (seq[i][0] !== 'prism' && seq[j][0] !== 'prism') [seq[i], seq[j]] = [seq[j], seq[i]]; }
  for (const [t, ex] of seq) onBeam(t, typeof ex === 'function' ? ex() : ex);

  // targets: at beam crossings first (mixed colours), then at beam ends
  const level = { w, h, tiles, pieces };
  const targets = [];
  const want = o.targets || 2;
  for (let round = 0; round < 12 && targets.length < want; round++) {
    const sim = simulate(level, pieces);
    const pass = new Map();
    for (const s of sim.segments) {
      const n = Math.max(Math.abs(s.x1 - s.x0), Math.abs(s.y1 - s.y0));
      for (let i = 1; i <= Math.floor(n); i++) {
        const x = Math.round(s.x0 + ((s.x1 - s.x0) * i) / n), y = Math.round(s.y0 + ((s.y1 - s.y0) * i) / n);
        if (!floor(x, y) || occ.has(key(x, y))) continue;
        const k = key(x, y);
        pass.set(k, (pass.get(k) || 0) | s.mask);
        const e = pass.get(k + 0.5) || new Set(); e.add(s.mask); pass.set(k + 0.5, e);
      }
    }
    const cand = [];
    for (const [k, m] of pass) {
      if (!Number.isInteger(k)) continue;
      const mixed = pass.get(k + 0.5).size > 1;
      cand.push({ k, m, score: (mixed ? 5 : 0) + r() });
    }
    // also beam end cells (just before rock / edge)
    for (const s of sim.segments) {
      if (s.end) continue;
      const ex = Math.round(s.x1 - DX[0] * 0), ey = Math.round(s.y1);
      if (floor(ex, ey) && !occ.has(key(ex, ey))) cand.push({ k: key(ex, ey), m: s.mask, score: 2 + r() });
    }
    if (!cand.length) break;
    cand.sort((a, b) => b.score - a.score);
    const c = cand[0];
    const x = c.k % w, y = Math.floor(c.k / w);
    pieces.push({ t: 'tgt', x, y, c: 'W' }); occ.add(c.k);
    targets.push(pieces[pieces.length - 1]);
    // fix every target's colour to what it now receives
    const s2 = simulate(level, pieces);
    for (const t of targets) t.c = BITS_NAME[s2.hits.get(key(t.x, t.y)) || 0] || 'X';
    // drop targets that lost their light
    for (let i = targets.length - 1; i >= 0; i--) if (targets[i].c === 'X') { const t = targets.splice(i, 1)[0]; pieces.splice(pieces.indexOf(t), 1); occ.delete(key(t.x, t.y)); }
  }
  if (!targets.length) return null;
  const solved = clonePieces(pieces);
  if (!simulate(level, solved).solved) return null;

  // scramble: rotatable mirrors/splitters/sources, some pieces moved to inventory
  const inv = {};
  const movable = pieces.filter((p) => p.t === 'mir' || p.t === 'split');
  let nInv = Math.min(o.inv || 0, movable.length);
  for (const p of movable) {
    if (nInv > 0 && r() < 0.6) { inv[p.t] = (inv[p.t] || 0) + 1; pieces.splice(pieces.indexOf(p), 1); nInv--; continue; }
    p.rot = true; if (r() < 0.7) p.o = 1 - p.o;
  }
  if (o.rotSources) for (const p of pieces) if (p.t === 'src' && r() < 0.6) { p.rot = true; p.d = (p.d + 1 + Math.floor(r() * 3)) % 4; }
  if (simulate(level, pieces).solved) return null;
  return { w, h, tiles, pieces, inv, seed };
}
