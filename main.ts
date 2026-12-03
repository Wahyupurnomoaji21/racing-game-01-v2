// Ember Ridge GP — the hand-in program (Node 22, standard library only).
//
// The game lives in this directory's game/ folder: plain static files a
// desktop browser loads offline (game/index.html plus its ES modules, no
// library, no network request). This program copies game/ and screenshots/
// from beside this file into the hand-in directory and writes
// dossier.json there with the vendored make.fun library, so the judge can
// read the game, its screenshots and a summary of the source.
//
// Run it locally with MAKEFUN_OUTPUT_DIR set, from any directory:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Without the variable it writes to /output, the grader's directory.
// Serve the game itself with `node serve.ts`, then open
// http://localhost:8080 in desktop Chrome.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// Every path below hangs off this file, never off the working directory:
// the grader runs the program from elsewhere and a relative path would
// point at nothing there.
const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

// The scorer's caps for this competition: four screenshots at most, each
// no more than 256 KiB, and the game tree inside its file, byte and path
// limits. The dossier text itself is capped well under its own maximum.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Count files and bytes under `dir`, following no symlinks. */
function measureTree(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else if (entry.isFile()) { files += 1; bytes += lstatSync(path).size; }
    }
  }
  return { files, bytes };
}

/**
 * The checks buildDossier would make, spelled out one line each, so a
 * local run prints every refusal instead of only the first one the
 * library stops at.
 */
function refusals(): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  if (!existsSync(gameDir) || !lstatSync(gameDir).isDirectory()) {
    found.push('dossier: game/ is missing or not a directory');
    return found;
  }
  const index = join(gameDir, 'index.html');
  if (!existsSync(index)) found.push('dossier: game/index.html is missing');
  else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
    found.push(`dossier cap: game/index.html is ${n(lstatSync(index).size)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }
  const tree = measureTree(gameDir);
  if (tree.files > CAPS.game_max_files!) {
    found.push(`dossier cap: game/ has ${n(tree.files)} files (max ${n(CAPS.game_max_files!)})`);
  }
  if (tree.bytes > CAPS.game_max_bytes!) {
    found.push(`dossier cap: game/ comes to ${n(tree.bytes)} bytes (max ${n(CAPS.game_max_bytes!)})`);
  }
  if (!existsSync(shotsDir) || !lstatSync(shotsDir).isDirectory()) {
    found.push('dossier: screenshots/ is missing or not a directory');
    return found;
  }
  const shots = readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.') && lstatSync(join(shotsDir, name)).isFile())
    .sort();
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
  if (shots.length > Math.min(CAPS.screenshots!.max!, DOSSIER_MAX_IMAGES)) {
    found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(Math.min(CAPS.screenshots!.max!, DOSSIER_MAX_IMAGES))})`);
  }
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    const size = lstatSync(path).size;
    if (size > Math.min(CAPS.screenshots!.max_bytes!, DOSSIER_MAX_BYTES)) {
      found.push(`dossier cap: screenshots/${name} is ${n(size)} bytes (max ${n(Math.min(CAPS.screenshots!.max_bytes!, DOSSIER_MAX_BYTES))})`);
    }
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const head = readFileSync(path).subarray(0, 8);
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
    if (Buffer.byteLength(`screenshots/${name}`) > GAME_PATH_MAX_BYTES) {
      found.push(`dossier cap: screenshots/${name} is a path over ${n(GAME_PATH_MAX_BYTES)} bytes`);
    }
  }
  return found;
}

mkdirSync(outDir, { recursive: true });
cpSync(gameDir, join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(shotsDir)) cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, CAPS));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const list = refusals();
  const lines = [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${list.length} ${list.length === 1 ? 'reason' : 'reasons'}):`,
    ...list.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ];
  console.error(list.length > 0 ? lines.join('\n') : `main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
