import { parseLevel, encodeLevel, applySolution, clonePieces } from './core/beam.js';
import { solve } from './core/solver.js';
import { Board, thumb, HEX, NAMES } from './board.js';
import * as chain from './chain.js';
import seeds from './data/seeds.json';

const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : String(k));
  return el;
};
const short = (a) => (a === chain.ADDR ? 'Pixelcraft' : a ? a.slice(0, 7) + '…' + a.slice(-4) : '');
const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const starsFor = (cost, par) => (cost <= par ? 3 : cost <= par + 2 ? 2 : 1);

// ---------- state
const S = {
  online: false,
  puzzles: seeds.map((s, i) => ({ id: i + 1, name: s.name, creator: chain.ADDR, level: s.level, par: s.par, record: s.par, holder: chain.ADDR, solvers: 0, attempts: 0 })),
  leaders: [],
  daily: 1,
  players: 0,
  account: null,
};
const local = JSON.parse(localStorage.getItem('refract.best') || '{}');
const saveLocal = () => localStorage.setItem('refract.best', JSON.stringify(local));

async function refresh() {
  try {
    const st = await chain.api('state');
    Object.assign(S, { online: true, puzzles: st.puzzles, leaders: st.leaders, daily: st.daily, players: st.players });
  } catch (e) {
    S.online = false;
    S.daily = 1 + (Math.floor(Date.now() / 86400000) % S.puzzles.length);
  }
  netChip();
}

function netChip() {
  const el = $('#net');
  el.className = 'chip ' + (S.online ? 'ok' : 'off');
  el.textContent = S.online ? `● ${chain.NET.chainId}` : '● offline mode';
  el.title = S.online ? `Reading the realm at ${chain.REALM}` : 'The realm could not be reached, so puzzles come from the bundled copy. Your solves are saved in this browser.';
}

function toast(msg, kind = '') {
  const t = h('div', { class: 'toast ' + kind }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.classList.add('out'), 4200);
  setTimeout(() => t.remove(), 4800);
}

function modal(title, ...body) {
  const close = () => wrap.remove();
  const wrap = h('div', { class: 'modal', onclick: (e) => e.target === wrap && close() },
    h('div', { class: 'card' }, h('button', { class: 'x', onclick: close, 'aria-label': 'Close' }, '×'), h('h2', {}, title), ...body));
  document.body.append(wrap);
  return close;
}

// ---------- wallet
async function onWallet() {
  if (!chain.hasAdena()) {
    modal('Connect a wallet',
      h('p', {}, 'Refract records solves on the Gno.land testnet. Install the ', h('a', { href: 'https://adena.app', target: '_blank', rel: 'noopener' }, 'Adena wallet'), ', then come back and press Connect.'),
      h('p', { class: 'dim' }, 'No wallet? You can still play every puzzle, and each puzzle offers a gnokey command to submit from a terminal.'));
    return;
  }
  try {
    S.account = await chain.connect();
    walletBtn();
    toast('Connected ' + short(S.account), 'good');
  } catch (e) { toast(e.message, 'bad'); }
}
function walletBtn() {
  const b = $('#wallet');
  b.textContent = S.account ? short(S.account) : 'Connect wallet';
  b.classList.toggle('on', !!S.account);
}

// ---------- router
let view = null;
function route() {
  view?.destroy?.();
  const app = $('#app');
  app.innerHTML = '';
  const hash = location.hash.slice(1) || '/';
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + hash || (hash.startsWith('/p/') && a.getAttribute('href') === '#/')));
  let m;
  if ((m = hash.match(/^\/p\/(\d+)/))) view = playView(app, +m[1]);
  else if (hash.startsWith('/make')) view = makeView(app);
  else if (hash.startsWith('/leaders')) view = leadersView(app);
  else view = homeView(app);
  window.scrollTo(0, 0);
}

// ---------- home
function homeView(app) {
  const daily = S.puzzles.find((p) => p.id === S.daily) || S.puzzles[0];
  const hero = h('section', { class: 'hero' },
    h('div', { class: 'hero-text' },
      h('h1', {}, 'Bend the light.', h('br'), 'Light every crystal.'),
      h('p', { class: 'lead' }, 'Refract is a colour-mixing light puzzle that lives on the Gno.land chain. Turn mirrors and lanterns, split white light with prisms, and mix red, green and blue. Every solution is judged by the on-chain rules engine and priced in moves, so records are real.'),
      h('div', { class: 'cta' },
        h('a', { class: 'btn primary', href: '#/p/' + daily.id }, '▶ Play the puzzle of the day'),
        h('a', { class: 'btn', href: '#/make' }, 'Make your own')),
      h('div', { class: 'stats' },
        h('div', {}, h('b', {}, S.puzzles.length), h('span', {}, 'puzzles')),
        h('div', {}, h('b', {}, S.online ? S.players : '–'), h('span', {}, 'players')),
        h('div', {}, h('b', {}, Object.keys(local).length), h('span', {}, 'solved by you')))),
    h('a', { class: 'daily', href: '#/p/' + daily.id },
      h('div', { class: 'tag' }, 'Puzzle of the day'),
      tile(daily, 260)));
  const grid = h('div', { class: 'grid' }, S.puzzles.map((p) => card(p)));
  app.append(hero, howTo(), h('h2', { class: 'sec' }, 'All puzzles'), grid,
    h('h2', { class: 'sec' }, 'Leaderboard'), leaderTable(S.leaders.slice(0, 5)),
    h('p', { class: 'more' }, h('a', { href: '#/leaders' }, 'Full leaderboard →')));
}
function tile(p, size) {
  let L; try { L = parseLevel(p.level); } catch { return h('div'); }
  const best = local[p.id];
  return h('div', { class: 'tile' }, thumb(L, size),
    h('div', { class: 'meta' }, h('b', {}, `#${p.id} ${p.name}`), h('span', {}, `par ${p.par}`, best ? h('em', {}, ' ' + stars(starsFor(best.cost, p.par))) : '')));
}
function card(p) {
  return h('a', { class: 'card-p' + (local[p.id] ? ' done' : ''), href: '#/p/' + p.id }, tile(p, 150),
    h('div', { class: 'sub' }, `by ${short(p.creator)} · ${p.solvers} solver${p.solvers === 1 ? '' : 's'}`));
}
function howTo() {
  const item = (icon, title, text) => h('div', { class: 'how' }, h('div', { class: 'ico' }, icon), h('b', {}, title), h('p', {}, text));
  return h('section', { class: 'hows' },
    item('🏮', 'Lanterns', 'Shine coloured light. A dashed ring means you can turn it: each quarter turn costs a move.'),
    item('◩', 'Mirrors', 'Bend light 90°. Ringed mirrors flip for one move. Half-mirrors let light through and reflect it too.'),
    item('◭', 'Prisms & glass', 'A prism splits white: red turns left, blue turns right, green goes on. Glass keeps only its colour.'),
    item('◆', 'Crystals', 'Each crystal needs exactly its colour. Yellow is red + green, cyan is green + blue, white is all three.'));
}

function leaderTable(rows) {
  if (!S.online) return h('p', { class: 'dim' }, 'The leaderboard is read from the chain. It appears when the realm is reachable.');
  if (!rows.length) return h('p', { class: 'dim' }, 'Nobody is on the board yet. Solve a puzzle and submit it to be first.');
  return h('table', { class: 'tbl' },
    h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Player'), h('th', {}, 'Stars'), h('th', {}, 'Solved'), h('th', {}, 'Records'), h('th', {}, 'Made'))),
    h('tbody', {}, rows.map((r, i) => h('tr', { class: r.addr === S.account ? 'me' : '' }, h('td', {}, i + 1), h('td', {}, h('a', { href: chain.realmURL('player/' + r.addr), target: '_blank', rel: 'noopener' }, short(r.addr))), h('td', {}, '★ ' + r.stars), h('td', {}, r.solved), h('td', {}, r.records), h('td', {}, r.created)))));
}
function leadersView(app) {
  app.append(h('h1', { class: 'page' }, 'Leaderboard'), h('p', { class: 'dim' }, 'Stars: ★★★ at or under par, ★★ within two moves, ★ for any solve. Holding a puzzle record means you found a cheaper solution than anyone else.'), leaderTable(S.leaders));
}

// ---------- play
function playView(app, id) {
  const p = S.puzzles.find((q) => q.id === id);
  if (!p) { app.append(h('h1', { class: 'page' }, 'Puzzle not found'), h('a', { href: '#/' }, '← All puzzles')); return; }
  const L = parseLevel(p.level);
  const canvas = h('canvas', { class: 'board', 'aria-label': 'Puzzle board' });
  const movesEl = h('b', {}, '0'), starsEl = h('span', { class: 'stars' }), litEl = h('span', {});
  const status = h('div', { class: 'status' });
  const submitBtn = h('button', { class: 'btn primary', disabled: true, onclick: () => submit() }, 'Submit on-chain');
  const satchel = h('div', { class: 'satchel' });
  const results = h('div', { class: 'results' });
  let board;
  const update = () => {
    if (!board) return;
    const { cost } = board.cost;
    movesEl.textContent = cost;
    const n = board.res.targets.length;
    litEl.textContent = `${board.res.lit}/${n} crystals lit`;
    starsEl.textContent = board.res.solved ? stars(starsFor(cost, p.par)) : '';
    submitBtn.disabled = !board.res.solved;
    status.className = 'status' + (board.res.solved ? ' win' : '');
    status.textContent = board.res.solved
      ? (cost <= p.par ? (cost < p.record ? 'New record! ' : 'Solved at par. ') : `Solved in ${cost}. Par is ${p.par}: can you do it cheaper? `) + (S.online ? 'Submit it to the chain.' : '')
      : 'Tap a ringed piece to turn it' + (L.invM + L.invH ? ', or tap an empty floor tile to place a piece from your satchel.' : '.');
    satchel.innerHTML = '';
    if (L.invM + L.invH) {
      satchel.append(h('span', { class: 'lbl' }, 'Satchel'));
      for (const k of ['M', 'H']) {
        const total = k === 'M' ? L.invM : L.invH;
        if (!total) continue;
        satchel.append(h('button', { class: 'chipbtn' + (board.tool === k ? ' on' : ''), onclick: () => { board.tool = k; update(); } }, `${k === 'M' ? 'Mirror' : 'Half-mirror'} ${board.left(k)}/${total}`));
      }
      satchel.append(h('span', { class: 'dim small' }, 'Placing costs 1, turned placement costs 2. Tap a placed piece to turn or remove it.'));
    }
    if (board.res.solved) {
      const c = cost;
      if (!local[id] || c < local[id].cost) { local[id] = { cost: c, solution: board.cost.solution }; saveLocal(); }
    }
  };
  board = new Board(canvas, { onChange: update });
  window.__refract = { board };
  board.setLevel(L);
  board.tool = L.invM ? 'M' : L.invH ? 'H' : null;

  async function submit() {
    const sol = board.cost.solution;
    if (!S.online) { toast('The realm is not reachable right now; your solve is saved in this browser.', ''); return; }
    if (!chain.hasAdena()) { showCmd(sol); return; }
    try {
      submitBtn.disabled = true; submitBtn.textContent = 'Waiting for wallet…';
      const r = await chain.call('Submit', [id, sol]);
      toast('Recorded on-chain ✓', 'good');
      await refresh(); loadResults();
      if (r?.hash) status.append(h('div', { class: 'small' }, 'tx ', h('code', {}, r.hash.slice(0, 16) + '…')));
    } catch (e) { toast(e.message, 'bad'); }
    submitBtn.textContent = 'Submit on-chain'; submitBtn.disabled = !board.res.solved;
  }
  function showCmd(sol) {
    const cmd = chain.gnokeyCmd('Submit', [id, sol]);
    modal('Submit from a terminal', h('p', {}, 'No Adena wallet was found. You can submit this solve with gnokey:'), h('pre', { class: 'cmd' }, cmd),
      h('button', { class: 'btn', onclick: () => { navigator.clipboard?.writeText(cmd); toast('Copied'); } }, 'Copy command'),
      h('p', { class: 'dim small' }, 'Or install ', h('a', { href: 'https://adena.app', target: '_blank', rel: 'noopener' }, 'Adena'), ' and reload.'));
  }
  async function loadResults() {
    results.innerHTML = '';
    if (!S.online) { results.append(h('p', { class: 'dim small' }, 'Results are read from the chain when the realm is reachable.')); return; }
    try {
      const rows = await chain.api('solves/' + id);
      const fresh = S.puzzles.find((q) => q.id === id); if (fresh) Object.assign(p, fresh);
      results.append(h('h3', {}, `Results · record ${p.record} by ${short(p.holder)}`));
      if (!rows.length) results.append(h('p', { class: 'dim small' }, 'No solves yet. Be first.'));
      else results.append(h('table', { class: 'tbl small' }, h('tbody', {}, rows.slice(0, 10).map((r) => h('tr', { class: r.player === S.account ? 'me' : '' }, h('td', {}, short(r.player)), h('td', {}, r.cost + ' moves'), h('td', {}, stars(r.stars)))))));
    } catch { results.append(h('p', { class: 'dim small' }, 'Could not load results.')); }
  }
  const idx = S.puzzles.findIndex((q) => q.id === id);
  const next = S.puzzles[idx + 1];
  const onKey = (e) => {
    if (e.target.closest('input,textarea')) return;
    if (e.key === 'z' || e.key === 'u') board.undo();
    if (e.key === 'r') board.reset();
  };
  window.addEventListener('keydown', onKey);
  app.append(h('section', { class: 'play' },
    h('div', { class: 'stage' }, canvas),
    h('aside', { class: 'side' },
      h('a', { class: 'back', href: '#/' }, '← All puzzles'),
      h('h1', {}, `#${p.id} ${p.name}`),
      h('div', { class: 'dim' }, `by ${short(p.creator)}`),
      h('div', { class: 'meter' }, h('div', {}, h('span', { class: 'lbl' }, 'Moves'), movesEl), h('div', {}, h('span', { class: 'lbl' }, 'Par'), h('b', {}, p.par)), h('div', {}, h('span', { class: 'lbl' }, 'Record'), h('b', {}, p.record))),
      h('div', { class: 'row' }, litEl, starsEl),
      status, satchel,
      h('div', { class: 'row btns' },
        h('button', { class: 'btn', onclick: () => board.undo(), title: 'Undo (Z)' }, '↶ Undo'),
        h('button', { class: 'btn', onclick: () => board.reset(), title: 'Reset (R)' }, '⟲ Reset'),
        submitBtn),
      local[id] ? h('button', { class: 'linkbtn', onclick: () => board.loadSolution(applySolution(L, local[id].solution).pieces) }, `Load your best (${local[id].cost} moves)`) : null,
      next ? h('a', { class: 'btn ghost', href: '#/p/' + next.id }, `Next: #${next.id} ${next.name} →`) : null,
      results,
      h('p', { class: 'small dim' }, h('a', { href: chain.realmURL('puzzle/' + id), target: '_blank', rel: 'noopener' }, 'View this puzzle on gno.land ↗')))));
  update();
  loadResults();
  return { destroy() { board.destroy(); window.removeEventListener('keydown', onKey); } };
}

// ---------- make
function makeView(app) {
  let L = { w: 7, h: 7, tiles: '.'.repeat(49), pieces: [], invM: 0, invH: 0 };
  const saved = localStorage.getItem('refract.draft');
  if (saved) try { L = parseLevel(saved); } catch { }
  let tool = 'S', color = 7, turns = true, testing = false, lastSolve = null;
  const canvas = h('canvas', { class: 'board' });
  const info = h('div', { class: 'status' });
  const levelBox = h('textarea', { class: 'lvl', rows: 3, spellcheck: 'false' });
  const nameIn = h('input', { class: 'inp', maxlength: 32, placeholder: 'Puzzle name' });
  const solveOut = h('div', { class: 'small' });
  const publishBtn = h('button', { class: 'btn primary', disabled: true, onclick: () => publish() }, 'Publish on-chain');
  const testBtn = h('button', { class: 'btn', onclick: () => { testing = !testing; sync(); } }, '▶ Test play');

  const tools = [
    ['.', 'Floor'], ['#', 'Rock'], ['~', 'Water'], ['S', 'Lantern'], ['M', 'Mirror'], ['H', 'Half-mirror'], ['F', 'Glass'], ['P', 'Prism'], ['T', 'Crystal'], ['L', 'Lock / unlock'], ['E', 'Erase'],
  ];
  const toolBar = h('div', { class: 'tools' });
  const colorBar = h('div', { class: 'colors' });
  const opts = h('div', { class: 'row' });
  const set = (i, ch) => { L.tiles = L.tiles.slice(0, i) + ch + L.tiles.slice(i + 1); };
  const board = new Board(canvas, {
    onTap: ({ x, y }, e) => {
      if (testing) { board.act(x, y, e.button === 2); return; }
      const i = y * L.w + x;
      const at = L.pieces.findIndex((p) => p.x === x && p.y === y);
      const pc = L.pieces[at];
      if ('.#~'.includes(tool)) { if (tool !== '.' && pc) L.pieces.splice(at, 1); set(i, tool); }
      else if (tool === 'E') { if (pc) L.pieces.splice(at, 1); else set(i, '.'); }
      else if (tool === 'L') { if (pc && 'SMH'.includes(pc.k)) pc.turns = !pc.turns; }
      else {
        if (pc && pc.k === tool) { // tap again to rotate or recolour
          if (tool === 'S') pc.s = (pc.s + 1) % 4; else if ('MH'.includes(tool)) pc.s ^= 1; else if ('FT'.includes(tool)) pc.color = color;
        } else {
          if (pc) L.pieces.splice(at, 1);
          if (L.pieces.length >= 48) { toast('At most 48 pieces'); return; }
          set(i, '.');
          L.pieces.push({ k: tool, x, y, s: tool === 'S' ? 1 : 0, color: 'SFT'.includes(tool) ? color : 0, turns: 'SMH'.includes(tool) ? turns : false, placed: false });
        }
      }
      changed();
    },
  });
  window.__refract = { board };
  function changed() { lastSolve = null; solveOut.innerHTML = ''; sync(); }
  function sync() {
    toolBar.innerHTML = '';
    for (const [k, label] of tools) toolBar.append(h('button', { class: 'chipbtn' + (tool === k ? ' on' : ''), onclick: () => { tool = k; sync(); } }, label));
    colorBar.innerHTML = '';
    for (const m of [1, 2, 4, 3, 6, 5, 7]) colorBar.append(h('button', { class: 'sw' + (color === m ? ' on' : ''), style: `background:${HEX[m]}`, title: NAMES[m], onclick: () => { color = m; sync(); } }));
    opts.innerHTML = '';
    const num = (label, val, min, max, fn) => h('label', { class: 'num' }, label, h('input', { type: 'number', min, max, value: val, onchange: (e) => fn(Math.max(min, Math.min(max, +e.target.value || min))) }));
    opts.append(
      num('Width', L.w, 3, 12, (v) => resize(v, L.h)), num('Height', L.h, 3, 12, (v) => resize(L.w, v)),
      num('Satchel mirrors', L.invM, 0, 4, (v) => { L.invM = v; changed(); }), num('Satchel half-mirrors', L.invH, 0, 4, (v) => { L.invH = v; changed(); }),
      h('label', { class: 'num' }, h('input', { type: 'checkbox', checked: turns, onchange: (e) => { turns = e.target.checked; } }), 'New pieces turnable'));
    const enc = encodeLevel(L);
    if (document.activeElement !== levelBox) levelBox.value = enc;
    localStorage.setItem('refract.draft', enc);
    let parsed = null, err = '';
    try { parsed = parseLevel(enc); } catch (e) { err = e.message; }
    testBtn.textContent = testing ? '✎ Back to editing' : '▶ Test play';
    if (parsed) {
      if (testing) { if (!board.L || board.L.src !== enc) board.setLevel(parsed); }
      else { board.setLevel(parsed); }
    }
    const nS = L.pieces.filter((p) => p.k === 'S').length, nT = L.pieces.filter((p) => p.k === 'T').length;
    info.textContent = err || (testing ? 'Testing: play your puzzle as a player would.' : `${nS} lantern(s), ${nT} crystal(s). Tap a placed lantern or mirror again to turn it. Rings mark pieces the player may turn.`);
    publishBtn.disabled = !(lastSolve?.solvable && lastSolve.par > 0 && S.online);
  }
  function resize(w, hh) {
    let t = '';
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) t += x < L.w && y < L.h ? L.tiles[y * L.w + x] : '.';
    L = { ...L, w, h: hh, tiles: t, pieces: L.pieces.filter((p) => p.x < w && p.y < hh) };
    changed();
  }
  function runSolver() {
    let parsed; try { parsed = parseLevel(encodeLevel(L)); } catch (e) { toast(e.message, 'bad'); return; }
    const nS = parsed.pieces.filter((p) => p.k === 'S').length, nT = parsed.pieces.filter((p) => p.k === 'T').length;
    if (!nS || !nT) { solveOut.textContent = 'Add at least one lantern and one crystal.'; return; }
    solveOut.textContent = 'Searching every combination…';
    setTimeout(() => {
      const t0 = performance.now();
      const r = solve(parsed, { limit: 1500000 });
      lastSolve = { ...r, level: parsed.src };
      solveOut.innerHTML = '';
      const already = r.solvable && r.par === 0;
      if (!r.solvable) solveOut.append(r.exhausted ? 'No solution exists. Add turnable pieces or satchel items.' : 'Too many combinations to search. Lock some pieces or shrink the satchel.');
      else if (already) solveOut.append('This board is already solved at the start. Turn something so the player has work to do.');
      else solveOut.append(h('b', {}, `Solvable · par ${r.par}`), ` · ${r.count} winning boards found in ${Math.round(performance.now() - t0)} ms. `,
        h('button', { class: 'linkbtn', onclick: () => { testing = true; sync(); board.loadSolution(applySolution(parsed, r.solutions[0]).pieces); } }, 'Show the best solution'));
      if (already) lastSolve.solvable = false;
      sync();
    }, 30);
  }
  async function publish() {
    const name = nameIn.value.trim();
    if (!/^[A-Za-z0-9 \-'!?.]{2,32}$/.test(name)) { toast('Name: 2 to 32 letters, digits, spaces or - \' ! ? .', 'bad'); return; }
    const args = [name, lastSolve.level, lastSolve.solutions[0]];
    if (!chain.hasAdena()) {
      const cmd = chain.gnokeyCmd('CreatePuzzle', args);
      modal('Publish from a terminal', h('p', {}, 'No Adena wallet found. Publish with gnokey:'), h('pre', { class: 'cmd' }, cmd), h('button', { class: 'btn', onclick: () => navigator.clipboard?.writeText(cmd) }, 'Copy command'));
      return;
    }
    try {
      publishBtn.disabled = true; publishBtn.textContent = 'Waiting for wallet…';
      await chain.call('CreatePuzzle', args);
      toast('Published! It is now on the shelf.', 'good');
      await refresh();
      const mine = S.puzzles[S.puzzles.length - 1];
      if (mine) location.hash = '#/p/' + mine.id;
    } catch (e) { toast(e.message, 'bad'); }
    publishBtn.textContent = 'Publish on-chain';
  }
  levelBox.addEventListener('change', () => { try { L = parseLevel(levelBox.value.trim()); changed(); } catch (e) { toast(e.message, 'bad'); } });
  app.append(h('section', { class: 'play make' },
    h('div', { class: 'stage' }, canvas),
    h('aside', { class: 'side' },
      h('h1', {}, 'Make a puzzle'),
      h('p', { class: 'dim small' }, 'Paint the board, place pieces, then let the solver prove it can be solved. The cheapest solution becomes the par, and the chain checks it again when you publish.'),
      toolBar, colorBar, opts, info,
      h('div', { class: 'row btns' }, h('button', { class: 'btn', onclick: runSolver }, '⚙ Find par'), testBtn,
        h('button', { class: 'btn ghost', onclick: () => { L = { w: L.w, h: L.h, tiles: '.'.repeat(L.w * L.h), pieces: [], invM: 0, invH: 0 }; testing = false; changed(); } }, 'Clear')),
      solveOut,
      h('div', { class: 'row' }, nameIn, publishBtn),
      S.online ? null : h('p', { class: 'dim small' }, 'Publishing needs the realm to be reachable.'),
      h('details', {}, h('summary', {}, 'Level string'), levelBox, h('p', { class: 'dim small' }, 'Paste a level string here to load it.')))));
  sync();
  return { destroy() { board.destroy(); } };
}

// ---------- boot
$('#wallet').addEventListener('click', onWallet);
window.addEventListener('hashchange', route);
(async () => {
  netChip();
  route();
  await refresh();
  route();
  if (chain.hasAdena()) {
    try { const r = await window.adena.GetAccount(); if (r.status === 'success') { S.account = r.data.address; walletBtn(); } } catch { }
  }
})();
