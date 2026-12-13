// Ember Deck — Descent into the Ashen Deep: entry hand-in (Node 22, stdlib only).
//
// The game itself is the static site under game/ (index.html plus ES modules,
// no build step, no network). This program copies game/ and screenshots/ into
// the output directory and writes dossier.json there with the kit's vendored
// buildDossier, exactly as the competition requires. Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Caps mirror the gate's: dossier text budget, at most 4 screenshots of
// 256 KiB, and game/ well inside the file-count and size limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Fail loudly here rather than at the gate if a required piece is missing:
// the dossier builder validates sizes, but a missing index.html or an empty
// screenshots/ folder is easier to fix when named plainly.
for (const required of ['game/index.html', 'game/style.css', 'game/src/main.js']) {
  if (!existsSync(join(here, required))) {
    throw new Error(`Ember Deck hand-in is missing ${required}`);
  }
}

writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('Ember Deck: game/, screenshots/ and dossier.json written to', out);
