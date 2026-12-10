// Refract rules engine for the browser. A line-for-line port of gno.land/p/.../beam,
// so the board you see is judged exactly as the realm will judge it on-chain.
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const RED = 1, GREEN = 2, BLUE = 4, WHITE = 7;
const MIRROR = [[1, 0, 3, 2], [3, 2, 1, 0]];
const LETTERS = '?RGYBMCW';
export const colorBits = (c) => Math.max(0, LETTERS.indexOf(c));
export const colorLetter = (m) => LETTERS[m & 7];
const D36 = '0123456789abcdefghijklmnopqrstuvwxyz';
const dig = (c) => D36.indexOf(c);

export function parseLevel(s) {
  const parts = s.split(';');
  if (parts.length !== 6 || parts[0] !== 'v1') throw new Error('level must look like v1;W;H;TILES;PIECES;INV');
  const w = +parts[1], h = +parts[2];
  if (!(w >= 3 && h >= 3 && w <= 12 && h <= 12)) throw new Error('board must be 3 to 12 tiles on each side');
  const tiles = parts[3];
  if (tiles.length !== w * h || /[^.#~]/.test(tiles)) throw new Error('bad tiles');
  const pieces = [];
  if (parts[4]) for (const tok of parts[4].split(',')) {
    const p = { k: tok[0], x: dig(tok[1]), y: dig(tok[2]), color: 0, s: 0, turns: tok.endsWith('r'), placed: false };
    if (p.k === 'S') { p.color = colorBits(tok[3]); p.s = dig(tok[4]); }
    else if (p.k === 'M' || p.k === 'H') p.s = dig(tok[3]);
    else if (p.k === 'F' || p.k === 'T') p.color = colorBits(tok[3]);
    else if (p.k !== 'P') throw new Error('bad piece ' + tok);
    if (tiles[p.y * w + p.x] !== '.') throw new Error('piece must stand on floor: ' + tok);
    pieces.push(p);
  }
  const inv = parts[5];
  return { w, h, tiles, pieces, invM: dig(inv[1]), invH: dig(inv[3]), src: s };
}

export function encodePiece(p) {
  let t = p.k + D36[p.x] + D36[p.y];
  if (p.k === 'S') t += colorLetter(p.color) + D36[p.s];
  else if (p.k === 'M' || p.k === 'H') t += D36[p.s];
  else if (p.k === 'F' || p.k === 'T') t += colorLetter(p.color);
  return t + (p.turns ? 'r' : '-');
}
export function encodeLevel(L) {
  return `v1;${L.w};${L.h};${L.tiles};${L.pieces.filter((p) => !p.placed).map(encodePiece).join(',')};m${D36[L.invM]}h${D36[L.invH]}`;
}

export const clonePieces = (ps) => ps.map((p) => ({ ...p }));
export const pieceAt = (ps, x, y) => ps.findIndex((p) => p.x === x && p.y === y);

// Cost of a board relative to the level's start, and the solution string that describes it.
export function costOf(L, ps) {
  let cost = 0; const toks = [];
  L.pieces.forEach((p0, i) => {
    const p = ps.find((q) => q.x === p0.x && q.y === p0.y && !q.placed);
    if (!p || !p0.turns || p.s === p0.s) return;
    cost += p0.k === 'S' ? (p.s - p0.s + 4) % 4 : 1;
    toks.push('r' + D36[p.x] + D36[p.y] + D36[p.s]);
  });
  for (const p of ps) if (p.placed) { cost += 1 + p.s; toks.push('p' + D36[p.x] + D36[p.y] + (p.k === 'M' ? 'm' : 'h') + p.s); }
  return { cost, solution: toks.join(',') };
}

// Apply a solution string (as the realm does). Throws on an invalid one.
export function applySolution(L, sol) {
  const ps = clonePieces(L.pieces);
  let cost = 0, um = 0, uh = 0;
  if (sol) for (const tok of sol.split(',')) {
    const x = dig(tok[1]), y = dig(tok[2]);
    if (tok[0] === 'r') {
      const i = pieceAt(ps, x, y); const p = ps[i]; const v = dig(tok[3]);
      if (!p || !p.turns) throw new Error('nothing to turn at ' + tok);
      cost += p.k === 'S' ? (v - p.s + 4) % 4 : v !== p.s ? 1 : 0; p.s = v;
    } else if (tok[0] === 'p') {
      const k = tok[3] === 'm' ? 'M' : 'H', o = dig(tok[4]);
      if (k === 'M') um++; else uh++;
      if (um > L.invM || uh > L.invH) throw new Error('not enough pieces');
      ps.push({ k, x, y, s: o, color: 0, turns: true, placed: true }); cost += 1 + o;
    } else throw new Error('bad token ' + tok);
  }
  return { pieces: ps, cost };
}

// Trace every beam. Returns segments for drawing plus per-crystal results.
export function trace(L, ps) {
  const { w, h, tiles } = L;
  const at = new Int16Array(w * h).fill(-1);
  ps.forEach((p, i) => (at[p.y * w + p.x] = i));
  const hits = new Array(ps.length).fill(0);
  const seen = new Uint8Array(w * h * 4);
  const queue = [];
  const segments = [];
  for (const p of ps) if (p.k === 'S') queue.push([p.x, p.y, p.s, p.color]);
  let steps = 0;
  while (queue.length && steps < 4096) {
    steps++;
    let [x, y, d, m] = queue.shift();
    let sx = x, sy = y;
    for (;;) {
      x += DX[d]; y += DY[d];
      if (x < 0 || y < 0 || x >= w || y >= h) { segments.push({ x0: sx, y0: sy, x1: x - DX[d] * 0.4, y1: y - DY[d] * 0.4, m, out: true }); break; }
      if (tiles[y * w + x] === '#') { segments.push({ x0: sx, y0: sy, x1: x - DX[d] * 0.45, y1: y - DY[d] * 0.45, m }); break; }
      const i = at[y * w + x];
      if (i < 0) continue;
      const key = (y * w + x) * 4 + d, bit = 1 << m;
      if (seen[key] & bit) { segments.push({ x0: sx, y0: sy, x1: x, y1: y, m }); break; }
      seen[key] |= bit;
      const p = ps[i];
      let stop = false;
      const endHere = () => { segments.push({ x0: sx, y0: sy, x1: x, y1: y, m }); sx = x; sy = y; };
      switch (p.k) {
        case 'T': hits[i] |= m; segments.push({ x0: sx, y0: sy, x1: x, y1: y, m, end: true }); stop = true; break;
        case 'S': segments.push({ x0: sx, y0: sy, x1: x - DX[d] * 0.35, y1: y - DY[d] * 0.35, m }); stop = true; break;
        case 'M': endHere(); d = MIRROR[p.s][d]; break;
        case 'H': endHere(); queue.push([x, y, MIRROR[p.s][d], m]); break;
        case 'F': endHere(); m &= p.color; if (!m) stop = true; break;
        case 'P': endHere();
          if (m & RED) queue.push([x, y, (d + 3) % 4, RED]);
          if (m & BLUE) queue.push([x, y, (d + 1) % 4, BLUE]);
          if (m & GREEN) m = GREEN; else stop = true;
          break;
      }
      if (stop) break;
    }
  }
  let solved = true, lit = 0;
  const targets = [];
  ps.forEach((p, i) => {
    if (p.k !== 'T') return;
    const ok = hits[i] === p.color;
    if (ok) lit++; else solved = false;
    targets.push({ i, piece: p, got: hits[i], ok });
  });
  return { segments, hits, targets, solved, lit };
}
