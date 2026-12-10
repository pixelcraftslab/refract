// Builds Refract's starter puzzles: generate candidates, prove each one's par with the
// exhaustive solver, and write them to seeds.json and the realm's seeds.gno.
import { generate } from './lib/generate.js';
import { parseLevel, encodeLevel, applySolution, trace } from '../web/src/core/beam.js';
import { solve } from '../web/src/core/solver.js';
import fs from 'node:fs';

const K = { src: 'S', mir: 'M', split: 'H', filter: 'F', prism: 'P', tgt: 'T' };
const D36 = '0123456789abcdefghijklmnopqrstuvwxyz';
function toV1(g) {
  const toks = g.pieces.map((p) => {
    let t = K[p.t] + D36[p.x] + D36[p.y];
    if (p.t === 'src') t += p.c + p.d;
    else if (p.t === 'mir' || p.t === 'split') t += p.o;
    else if (p.t === 'filter' || p.t === 'tgt') t += p.c;
    const turns = (p.t === 'mir' || p.t === 'split' || p.t === 'src') && p.rot;
    return t + (turns ? 'r' : '-');
  });
  return `v1;${g.w};${g.h};${g.tiles.join('')};${toks.join(',')};m${g.inv.mir || 0}h${g.inv.split || 0}`;
}

const presets = {
  first:  { w: 5, h: 5, sources: 1, colors: ['W'], mirrors: 2, targets: 1, rocks: 0.05 },
  turns:  { w: 6, h: 6, sources: 1, colors: ['W'], mirrors: 4, targets: 1, rocks: 0.08 },
  two:    { w: 7, h: 6, sources: 2, colors: ['W'], mirrors: 5, targets: 2, rocks: 0.08 },
  half:   { w: 7, h: 6, sources: 1, colors: ['W'], mirrors: 3, splitters: 1, targets: 2, rocks: 0.07, inv: 1 },
  glass:  { w: 7, h: 7, sources: 1, colors: ['W'], mirrors: 4, splitters: 1, filters: 2, targets: 2, rocks: 0.06, inv: 1 },
  prism:  { w: 7, h: 7, sources: 1, colors: ['W'], mirrors: 4, prisms: 1, targets: 3, rocks: 0.05, inv: 1 },
  mix:    { w: 7, h: 7, sources: 2, colors: ['R', 'G', 'B', 'W'], mirrors: 5, prisms: 1, splitters: 1, targets: 3, rocks: 0.05, inv: 1, rotSources: true },
  storm:  { w: 8, h: 8, sources: 2, colors: ['W', 'R', 'B'], mirrors: 6, prisms: 1, splitters: 1, filters: 1, targets: 3, rocks: 0.05, inv: 2, rotSources: true },
};
// [preset, how many, par range]
const plan = [['first', 1, [1, 2]], ['turns', 2, [3, 4]], ['two', 1, [4, 5]], ['half', 2, [3, 5]], ['glass', 2, [4, 6]], ['prism', 2, [4, 6]], ['mix', 2, [5, 7]], ['storm', 2, [6, 8]]];
const names = ['First Light', 'Corner Lamp', 'Switchback', 'Twin Lanterns', 'Halfway House', 'Fork in the Road', 'Stained Glass', 'Rose Window', 'Rainbow Fan', 'Spectrum', 'Amber Hour', 'Mixed Signals', 'Thunderhead', 'Lighthouse Keeper'];
const out = [];
const used = new Set();
for (const [preset, n, [lo, hi]] of plan) {
  let got = 0;
  for (let s = 1; s < 4000 && got < n; s++) {
    const seed = s * 7919 + preset.length * 131 + 97;
    const g = generate(seed, presets[preset]);
    if (!g) continue;
    const str = toV1(g);
    if (used.has(str)) continue;
    let L;
    try { L = parseLevel(str); } catch { continue; }
    if (trace(L, L.pieces).solved) continue;
    const r = solve(L, { limit: 1_500_000 });
    if (!r.solvable || !r.exhausted || r.par < lo || r.par > hi || r.count > 6) continue;
    const check = applySolution(L, r.solutions[0]);
    if (!trace(L, check.pieces).solved || check.cost !== r.par) throw new Error('solution check failed');
    used.add(str);
    out.push({ name: names[out.length], level: encodeLevel(L), solution: r.solutions[0], par: r.par, preset, seed, solutions: r.count });
    got++;
    console.log(out.length, names[out.length - 1], preset, 'par', r.par, 'sols', r.count, str);
  }
}
fs.mkdirSync('web/src/data', { recursive: true });
fs.writeFileSync('web/src/data/seeds.json', JSON.stringify(out, null, 1));
const gno = `package refract

// Starter puzzles by Pixelcraft. Each par was proven minimal by an exhaustive search
// (scripts/make-seeds.mjs); init() re-verifies every solution with the beam package.
var seedPuzzles = []struct{ name, level, solution string }{
${out.map((o) => `\t{${JSON.stringify(o.name)}, ${JSON.stringify(o.level)}, ${JSON.stringify(o.solution)}}, // par ${o.par}`).join('\n')}
}
`;
fs.writeFileSync('gno/r/refract/seeds.gno', gno);
console.log('wrote', out.length);
