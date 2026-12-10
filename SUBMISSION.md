# Gnome Tavern Hackathon submission: Refract

Field values for the DoraHacks BUIDL form (https://dorahacks.io/hackathon/gnome-tavern). Submit under the handle/team **Pixelcraft**.

| Field | Value |
| --- | --- |
| BUIDL name | Refract |
| Tagline / one-liner | A colour-mixing light puzzle whose rules engine, puzzles, records and leaderboard live on Gno.land |
| Category | Gaming / dApp (realm + package + web client) |
| Website / live app | https://refract-puzzles.netlify.app |
| Testnet deployment (realm) | https://onyx.testnets.gno.land/r/g18jvcg2d45s8u4xhp4p33fphvz3wm73gx3vyx3j/refract |
| Testnet deployment (package) | https://onyx.testnets.gno.land/p/g18jvcg2d45s8u4xhp4p33fphvz3wm73gx3vyx3j/beam |
| Realm path | gno.land/r/g18jvcg2d45s8u4xhp4p33fphvz3wm73gx3vyx3j/refract (chain id onyx-1) |
| GitHub | https://github.com/pixelcraftslab/refract |
| Demo video | https://refract-puzzles.netlify.app/demo.mp4 (89 s, captioned; file also at media/refract-demo.mp4 in the repo) |
| Logo | web/public/favicon.svg (or og.png as a banner: https://refract-puzzles.netlify.app/og.png) |
| Team | Pixelcraft (X: @pixelcraftapps, contact: swbt0r8x@mail.grokbot.com) |
| Payout wallet (if asked) | the Gno.land address the owner chooses (see below) |

## Short description

Refract is a colour-mixing light puzzle that lives on Gno.land. Turn mirrors and lanterns, place half-mirrors, split white light with prisms and mix red, green and blue until every crystal glows. The puzzle rules are a Gno package (`p/.../beam`) and the realm re-checks every solution on-chain, prices it in moves and records stars, solvers and records, so the leaderboard can't be faked. Anyone can design a puzzle in the browser editor, prove it with the built-in solver, and publish it with `CreatePuzzle`, which verifies it again on-chain and sets par.

## Longer description (for the BUIDL page)

**What it is.** A polished browser puzzle game with an on-chain heart. 14 hand-curated starter puzzles (each par proven minimal by an exhaustive solver) teach mirrors, half-mirrors, coloured glass, prisms and additive colour mixing. Stars: ★★★ at par, ★★ within two moves, ★ for any solve. Beat the record to take it.

**What's on-chain.**
- `gno.land/p/g18jvcg2d45s8u4xhp4p33fphvz3wm73gx3vyx3j/beam`: a pure rules engine: level and solution formats, `Apply`, `Trace` (bounded BFS over cell × direction × colour, so loops and beam splits always terminate) and `Verify`.
- `gno.land/r/g18jvcg2d45s8u4xhp4p33fphvz3wm73gx3vyx3j/refract`: the puzzle shelf, `Submit`, `CreatePuzzle`, stars, records, fans, leaderboard, events (`Solved`, `Record`, `PuzzleCreated`), and a `Render` that draws every board as an SVG traced by the engine, so the whole game is browsable in gnoweb. `init()` re-verifies all seed puzzles at deploy time.
- JSON render paths (`api/state`, `api/puzzle/<id>`, `api/solves/<id>`, `api/player/<addr>`) let any client read state with a plain `abci_query`.

**Client.** Vanilla JS + canvas with glowing additive light, animated pieces, undo and reset, a level editor with an exhaustive solver, Adena wallet integration (`DoContract` with `/vm.m_call`), a gnokey fallback command for every action, GnoConnect meta tags, and an offline fallback.

**Why it's a good fit for Gno.** The same rulebook runs in the browser (a line-for-line JS port) and on-chain, so what you see is exactly what the chain judges. Puzzles become composable on-chain objects that other realms can verify with `beam.Verify`.

## Submission steps (owner)

1. Make sure the testnet deployment is live: open https://onyx.testnets.gno.land/r/g18jvcg2d45s8u4xhp4p33fphvz3wm73gx3vyx3j/refract. It should show the Refract home page with 14 puzzles.
2. Sign in to DoraHacks with the Pixelcraft handle → https://dorahacks.io/hackathon/gnome-tavern → **Submit BUIDL**.
3. Create the BUIDL with the field values above (name, tagline, description, links, demo video, logo).
4. Select the Gnome Tavern hackathon and submit before **2026-12-18 01:00 UTC**.

Only if Refract wins: the organizer contacts winners on Dec 21 for KYC (deadline Dec 22) and may ask for a W-8BEN. These are private to the organizer; winners are announced publicly by project name or handle only. The prize goes to a Gno.land wallet address.
