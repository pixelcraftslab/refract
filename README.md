# Refract

**A colour-mixing light puzzle that lives on Gno.land.** Turn mirrors and lanterns, place half-mirrors, split white light with prisms and mix red, green and blue until every crystal glows. The rules engine is a Gno package, every solution is re-checked on-chain, and puzzles, stars, records and the leaderboard are realm state. Anyone can design a puzzle in the browser and publish it on-chain.

- ▶ **Play:** https://refract-puzzles.netlify.app
- ⛓ **Realm (Onyx testnet):** https://onyx.testnets.gno.land/r/g18jvcg2d45s8u4xhp4p33fphvz3wm73gx3vyx3j/refract
- 📦 **Rules engine package:** https://onyx.testnets.gno.land/p/g18jvcg2d45s8u4xhp4p33fphvz3wm73gx3vyx3j/beam
- 🎬 **Demo video (89 s):** https://refract-puzzles.netlify.app/demo.mp4 (also in [`media/refract-demo.mp4`](media/refract-demo.mp4))

![Playing a puzzle](media/play.png)

## How to play

| Piece | What it does |
| --- | --- |
| 🏮 Lantern | Shines a beam of its colour. A dashed ring means you may turn it; each quarter turn clockwise costs one move. |
| ⟋ Mirror | Bends light 90°. A ringed mirror flips for one move. |
| ⟋ Half-mirror | Reflects light *and* lets it pass, splitting one beam into two. |
| ▲ Prism | Splits white light: red turns left, blue turns right, green carries on. |
| ▮ Glass | Keeps only its own colour. |
| ◆ Crystal | Needs exactly its colour. Yellow = red + green, cyan = green + blue, magenta = red + blue, white = all three. |

Some puzzles give you a **satchel** of mirrors or half-mirrors to place on empty floor (1 move, or 2 if you place it turned). Every puzzle has a **par**: the cheapest possible solution, proven by an exhaustive solver. Solve at par for ★★★, within two moves for ★★, otherwise ★. If you ever beat the record you take it.

Connect the [Adena](https://adena.app) wallet and press **Submit on-chain**: the realm replays your solution with the beam engine, prices it, and records your stars. No wallet? Every puzzle also offers a ready-made `gnokey` command. If the testnet can't be reached, the site falls back to a bundled copy of the starter puzzles and saves progress in the browser.

### Make your own

![Puzzle editor](media/make.png)

The **Make** page is a full level editor: paint floor, rock and water, drop lanterns, mirrors, prisms, glass and crystals, choose which pieces players may turn, and fill the satchel. **Find par** runs the same exhaustive solver used for the starter set; **Publish on-chain** calls `CreatePuzzle`, which parses the level, rejects boards that start solved, verifies your solution with the engine and sets par from its cost. New puzzles appear on the shelf instantly for everyone.

### Native gnoweb view

![gnoweb rendering](media/gnoweb.png)

The realm's `Render` draws each board as an SVG (beams traced by the engine) and lists puzzles, results and the leaderboard, so Refract is browsable on gno.land with no frontend at all.

## Architecture

```
gno/p/beam       Rules engine (pure package): level and solution formats, Apply, Trace, Verify
gno/r/refract    Realm: puzzle shelf, Submit / CreatePuzzle, stars, records, leaderboard, Render + JSON API
web/             Static client (vanilla JS + canvas, esbuild): play, editor with solver, Adena wallet
scripts/         Seed generator (make-seeds.mjs) and testnet deploy script
```

- **One rulebook, two runtimes.** `web/src/core/beam.js` is a line-for-line port of `p/beam`, so the board you see is judged exactly as the chain will judge it. The 14 starter puzzles were generated and solved in JS, then re-verified by the realm's `init()`; deployment fails if any seed disagrees.
- **Cheap, bounded tracing.** `Trace` is a breadth-first walk over (cell, direction, colour) with a visited bitset and a hard step cap, so loops and half-mirror cascades terminate and gas stays predictable (a Submit uses about 10 M gas).
- **Reads without a wallet.** The client reads realm state with plain `abci_query` calls (`vm/qrender` on `api/...` paths that return JSON). Writes go through Adena's `DoContract` with `/vm.m_call` messages. The page carries GnoConnect meta tags.

### Realm API

| Function | Kind | Description |
| --- | --- | --- |
| `Submit(cur, id int, solution string) string` | crossing | Verify and record a solve; updates stars, solvers, fans, record holder; emits `Solved` / `Record` events |
| `CreatePuzzle(cur, name, level, solution string) int` | crossing | Publish a puzzle; the solution proves it is solvable and sets par; emits `PuzzleCreated` |
| `SetHidden(cur, id int, hidden bool)` | crossing, admin | Hide an abusive puzzle from listings |
| `Check(id int, solution string) string` | read | Price a solution without recording it |
| `PuzzleJSON`, `PuzzlesJSON`, `SolvesJSON`, `PlayerJSON`, `LeaderboardJSON`, `StateJSON` | read | JSON views |

Render paths: `` (home), `puzzle/<id>`, `player/<addr>`, `make`, and `api/state`, `api/puzzle/<id>`, `api/solves/<id>`, `api/player/<addr>` (raw JSON for clients).

### Formats

Level: `v1;W;H;TILES;PIECES;INV`. Tiles are `.` floor, `#` rock, `~` water (light crosses water, pieces can't stand on it). Pieces are comma-separated tokens with base-36 coordinates: `S<x><y><colour><dir><r|->` lantern, `M<x><y><o><r|->` mirror (`0` = /, `1` = \), `H…` half-mirror, `F<x><y><colour>-` glass, `P<x><y>-` prism, `T<x><y><colour>-` crystal; `r` marks a piece the player may turn. Colours are `R G B Y C M W`. `INV` is the satchel, `m<n>h<n>`.

Solution: comma-separated `r<x><y><v>` (set a piece's final state) and `p<x><y><m|h><o>` (place a satchel piece). Cost = quarter turns for lanterns, 1 per flipped mirror, 1 + o per placement.

## Run it locally

Requires the Gno toolchain (`gno`, `gnokey`, `gnodev`) and Node 18+.

```sh
# tests
cd gno && gno test ./p/beam/ ./r/refract/

# local chain + gnoweb with both packages loaded
cd gno && gnodev local .
#   gnoweb: http://127.0.0.1:8888/r/g18jvcg2d45s8u4xhp4p33fphvz3wm73gx3vyx3j/refract

# web client against the local node
cd web && npm install && npm run dev
#   open http://localhost:5174/?rpc=http://127.0.0.1:26657&chain=dev
```

`node scripts/make-seeds.mjs` regenerates the starter puzzles (both the JSON for the client and `gno/r/refract/seeds.gno`).

## Deploy

```sh
KEY=<your key> ./scripts/deploy-testnet.sh     # defaults to Onyx (onyx-1)
```

The realm lives under its deployer's address namespace, so deploying your own copy means changing the address in the two `gnomod.toml` files, the `admin` constant and `web/src/chain.js`.

## License

MIT © Pixelcraft. Made by [Pixelcraft](https://x.com/pixelcraftapps).
