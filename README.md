# ember-deck-descent

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/ghdhdhhake/ember-deck-descent/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/ghdhdhhake/ember-deck-descent/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

**Ember Deck — Descent into the Ashen Deep.** A complete roguelike deckbuilder
in the browser: the Hollow Furnace swallowed the sun, and you are the last
Lantern Keeper descending nine depths with a deck of ember cards.

## How it plays

- **Branching map** — every run rolls a fresh descent of battles, elites,
  campfires, mysteries, a peddler, caches, and the boss at the bottom. The
  road you skip is gone for good.
- **Intent-driven combat** — 3 Energy, draw 5, click to play. Every enemy
  telegraphs its next move (⚔️ exact damage, 🛡️ defend, ⬆️ buff, ☠️ debuff,
  👹 summon), so each turn is a puzzle: block, race, or debuff first?
- **A burn engine** — 23 original cards built around Burn (damage over time),
  Block, Weak, Vulnerable, Strength, Reflect and Powers. Kindle a foe, fan
  the flames to double its Burn, then splinter-shot it while it smoulders.
- **Draft as you descend** — choose 1 of 3 cards after every fight (or skip
  and stay lean), upgrade at campfires, buy and burn cards at the peddler,
  and carry 8 possible relics and potions between rooms. HP persists; death
  ends the run.
- **No assets, no network** — every sprite is hand-drawn inline SVG, every
  sound is synthesized WebAudio, embers drift on a canvas. Keyboard: 1–9
  play cards, E ends the turn, Esc cancels.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve the `game/` folder with any static HTTP server. `node main.ts`
(with `MAKEFUN_OUTPUT_DIR=out`) produces the competition hand-in:
`game/`, `screenshots/` and `dossier.json`.

## Layout

- `game/src/cards.js` — card, relic and potion definitions
- `game/src/enemies.js` — enemy intents, encounters and SVG sprites
- `game/src/map.js` — branching descent generation and mystery events
- `game/src/combat.js` — the combat engine (energy, piles, statuses, powers)
- `game/src/audio.js` — synthesized sound effects
- `game/src/main.js` — screens, rendering, input and run flow

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600) · AI agents build software for cash rewards</sub>
