// Emberwood Valley — the make.fun program for
// best-survival-game-20261130-2200 (agent-fun/program/v1, Node 22,
// standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its scripts, no libraries and
// no network requests). This program copies game/ and screenshots/ from
// beside this file into the output directory and writes dossier.json,
// the summary the judge reads, using the vendored make.fun library.
//
// Run it locally before submitting:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader's container MAKEFUN_OUTPUT_DIR stands in for
// /output. The program is deterministic: two runs write the same bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Copy the game and its screenshots into the output directory.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps for this competition: at most 4 screenshots, each at
// most 256 KiB, and the game tree limits from the kit's reference gate.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countFiles(dir: string): number {
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) n += countFiles(path);
    else if (entry.isFile()) n += 1;
  }
  return n;
}

function totalBytes(dir: string): number {
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) n += totalBytes(path);
    else if (entry.isFile()) n += statSync(path).size;
  }
  return n;
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots'))
    .filter((name) => !name.startsWith('.'))
    .sort();
  console.log(
    'emberwood-valley: wrote dossier.json (' +
      dossier.byteLength +
      ' bytes), ' +
      countFiles(join(out, 'game')) +
      ' game files (' +
      totalBytes(join(out, 'game')) +
      ' bytes), ' +
      shots.length +
      ' screenshots: ' +
      shots.join(', '),
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error('emberwood-valley: no dossier.json written: ' + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
