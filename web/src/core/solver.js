// Exhaustive solver: tries every turn of every turnable piece and every placement of the
// satchel pieces, and returns the cheapest boards that light every crystal.
import { trace, clonePieces, costOf } from './beam.js';

export function solve(L, { limit = 2_000_000 } = {}) {
  const base = clonePieces(L.pieces);
  const turn = base.filter((p) => p.turns);
  const occupied = new Set(base.map((p) => p.y * L.w + p.x));
  const free = [];
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.tiles[y * L.w + x] === '.' && !occupied.has(y * L.w + x)) free.push([x, y]);
  const inv = [...Array(L.invM).fill('M'), ...Array(L.invH).fill('H')];
  const s0 = turn.map((p) => p.s);
  let best = Infinity, sols = [], evals = 0, count = 0;
  const placements = [];
  const rec = (i, start, acc) => {
    if (placements.length > 300000) return;
    if (i === inv.length) { placements.push(acc.slice()); return; }
    const same = i > 0 && inv[i - 1] === inv[i];
    for (let k = same ? start : 0; k < free.length; k++) {
      if (acc.some((a) => a.k === k)) continue;
      for (const o of [0, 1]) { acc.push({ k, kind: inv[i], o }); rec(i + 1, k + 1, acc); acc.pop(); }
    }
  };
  rec(0, 0, []);
  const turnRec = (i, cost, ps) => {
    if (evals > limit || cost > best) return;
    if (i === turn.length) {
      evals++;
      if (trace(L, ps).solved) {
        count++;
        if (cost < best) { best = cost; sols = []; }
        if (sols.length < 3) sols.push(costOf(L, ps).solution);
      }
      return;
    }
    const p = turn[i];
    const states = p.k === 'S' ? 4 : 2;
    for (let v = 0; v < states; v++) {
      const c = p.k === 'S' ? (v - s0[i] + 4) % 4 : v !== s0[i] ? 1 : 0;
      p.s = v;
      turnRec(i + 1, cost + c, ps);
    }
    p.s = s0[i];
  };
  for (const pl of placements) {
    const extra = pl.map(({ k, kind, o }) => ({ k: kind, x: free[k][0], y: free[k][1], s: o, color: 0, turns: true, placed: true }));
    const pc = pl.reduce((s, a) => s + 1 + a.o, 0);
    if (pc > best) continue;
    turnRec(0, pc, base.concat(extra));
    if (evals > limit) break;
  }
  return { solvable: best < Infinity, par: best, solutions: sols, count, evals, exhausted: evals <= limit };
}
