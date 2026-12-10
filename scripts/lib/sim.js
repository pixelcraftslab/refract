// Beacon Isles — beam simulation (pure, shared by the game, the solver and the generator).
// Grid coordinates: x to the east, y to the south. Directions: 0=N 1=E 2=S 3=W.
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const R = 1, G = 2, B = 4, W = 7;
export const COLOR_BITS = { R, G, B, Y: R | G, C: G | B, M: R | B, W };
export const BITS_NAME = { 1: 'R', 2: 'G', 4: 'B', 3: 'Y', 6: 'C', 5: 'M', 7: 'W' };

// Mirror orientation 0 = "/" , 1 = "\"
const MIRROR = [
  [1, 0, 3, 2], // "/": N->E, E->N, S->W, W->S
  [3, 2, 1, 0], // "\": N->W, E->S, S->E, W->N
];
export const reflect = (o, d) => MIRROR[o][d];

/**
 * level: { w, h, tiles: string[] ('.' floor, '#' rock, '~' open water/void), pieces: Piece[] }
 * Piece: { t: 'src'|'mir'|'split'|'prism'|'filter'|'tgt'|'block', x, y, c?, d?, o?, rot?, placed? }
 * Returns { segments: [{x0,y0,x1,y1,mask}], hits: Map(key -> mask), solved, targets: [{piece, got, ok}] }
 */
export function simulate(level, pieces = level.pieces) {
  const { w, h, tiles } = level;
  const at = new Map();
  for (const p of pieces) at.set(p.y * w + p.x, p);
  const hits = new Map();
  const segments = [];
  const seen = new Set();
  const queue = [];
  for (const p of pieces) if (p.t === 'src') queue.push({ x: p.x, y: p.y, d: p.d, m: COLOR_BITS[p.c] });
  let guard = 0;
  while (queue.length && guard++ < 20000) {
    const b = queue.shift();
    let x = b.x, y = b.y, d = b.d, m = b.m;
    const sx = x, sy = y;
    let steps = 0;
    for (;;) {
      const nx = x + DX[d], ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) { // beam leaves the island
        segments.push({ x0: sx, y0: sy, x1: x + DX[d] * 0.6, y1: y + DY[d] * 0.6, mask: m, out: true });
        break;
      }
      x = nx; y = ny; steps++;
      const tile = tiles[y][x];
      if (tile === '#') { segments.push({ x0: sx, y0: sy, x1: x - DX[d] * 0.45, y1: y - DY[d] * 0.45, mask: m }); break; }
      const p = at.get(y * w + x);
      if (!p) continue;
      const key = `${x},${y},${d},${m}`;
      if (seen.has(key)) { segments.push({ x0: sx, y0: sy, x1: x, y1: y, mask: m }); break; }
      seen.add(key);
      if (p.t === 'tgt') {
        hits.set(y * w + x, (hits.get(y * w + x) || 0) | m);
        segments.push({ x0: sx, y0: sy, x1: x, y1: y, mask: m, end: 'tgt' });
        break;
      }
      if (p.t === 'src' || p.t === 'block') { segments.push({ x0: sx, y0: sy, x1: x - DX[d] * 0.4, y1: y - DY[d] * 0.4, mask: m }); break; }
      segments.push({ x0: sx, y0: sy, x1: x, y1: y, mask: m });
      if (p.t === 'mir') {
        queue.push({ x, y, d: reflect(p.o, d), m });
      } else if (p.t === 'split') {
        queue.push({ x, y, d, m });
        queue.push({ x, y, d: reflect(p.o, d), m });
      } else if (p.t === 'filter') {
        const mm = m & COLOR_BITS[p.c];
        if (mm) queue.push({ x, y, d, m: mm });
      } else if (p.t === 'prism') {
        // white light fans out: red turns left, green goes straight, blue turns right
        if (m & R) queue.push({ x, y, d: (d + 3) % 4, m: R });
        if (m & G) queue.push({ x, y, d, m: G });
        if (m & B) queue.push({ x, y, d: (d + 1) % 4, m: B });
      }
      break;
    }
  }
  const targets = [];
  let solved = true, any = false;
  for (const p of pieces) {
    if (p.t !== 'tgt') continue;
    any = true;
    const got = hits.get(p.y * w + p.x) || 0;
    const ok = got === COLOR_BITS[p.c];
    if (!ok) solved = false;
    targets.push({ piece: p, got, ok });
  }
  return { segments, hits, solved: solved && any, targets };
}

export const ROTATABLE = { src: 4, mir: 2, split: 2 };
export function rotateStates(p) { return p.rot ? ROTATABLE[p.t] || 1 : 1; }
export function rotate(p) {
  if (!p.rot) return false;
  if (p.t === 'src') p.d = (p.d + 1) % 4;
  else if (p.t === 'mir' || p.t === 'split') p.o = 1 - p.o;
  else return false;
  return true;
}
export const clonePieces = (ps) => ps.map((p) => ({ ...p }));
export const isFloor = (level, x, y) => level.tiles[y]?.[x] === '.';
