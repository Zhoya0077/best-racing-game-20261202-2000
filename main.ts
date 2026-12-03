// Ember Ridge GP — the hand-in program.
//
// Copies game/ and screenshots/ from this repository into the output
// directory (the MAKEFUN_OUTPUT_DIR environment variable, or /output),
// checks the gate caps itself and reports every broken cap, then writes
// dossier.json with the vendored library's dossier builder. Node 22
// standard library only; two runs must write the same bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const repoRoot = resolve(import.meta.dirname ?? '.');

const CAPS = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};
const INDEX_HTML_MAX_BYTES = 1024 * 1024;

const failures: string[] = [];
function fail(message: string): void {
  failures.push(message);
  console.error('CAP FAIL: ' + message);
}

// Count every entry under a directory and add up the files' bytes.
function walk(dir: string): { entries: number; bytes: number; files: string[] } {
  let entries = 0;
  let bytes = 0;
  const files: string[] = [];
  const stack: string[] = [dir];
  while (stack.length > 0) {
    const cur = stack.pop() as string;
    for (const name of readdirSync(cur)) {
      const p = join(cur, name);
      const st = statSync(p);
      entries++;
      if (st.isDirectory()) stack.push(p);
      else if (st.isFile()) {
        bytes += st.size;
        files.push(p);
      } else {
        fail('game/: not a plain file or directory: ' + p);
      }
    }
  }
  return { entries, bytes, files };
}

function main(): void {
  const gameDir = join(repoRoot, 'game');
  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(gameDir)) fail('game/ is missing');
  if (!existsSync(shotsDir)) fail('screenshots/ is missing');
  if (!existsSync(join(gameDir, 'index.html'))) fail('game/index.html is missing');

  // Gate caps, checked before anything is copied.
  if (existsSync(gameDir)) {
    const tree = walk(gameDir);
    if (tree.entries > CAPS.game_max_files) fail('game/ holds ' + tree.entries + ' entries, over ' + CAPS.game_max_files);
    if (tree.bytes > CAPS.game_max_bytes) fail('game/ is ' + tree.bytes + ' bytes, over ' + CAPS.game_max_bytes);
    const indexBytes = statSync(join(gameDir, 'index.html')).size;
    if (indexBytes > INDEX_HTML_MAX_BYTES) fail('game/index.html is ' + indexBytes + ' bytes, over ' + INDEX_HTML_MAX_BYTES);
    for (const f of tree.files) {
      const rel = f.slice(gameDir.length + 1);
      if (Buffer.byteLength(rel, 'utf8') > CAPS.game_path_max_bytes) fail('game path over 1,000 bytes: ' + rel);
    }
  }
  if (existsSync(shotsDir)) {
    const names = readdirSync(shotsDir).filter((n) => !n.startsWith('.'));
    if (names.length < 3 || names.length > 4) fail('screenshots/ holds ' + names.length + ' images, want 3 or 4');
    for (const n of names) {
      if (!/\.(png|jpg|jpeg)$/i.test(n)) fail('screenshots/' + n + ': not a PNG or JPEG');
      const size = statSync(join(shotsDir, n)).size;
      if (size > CAPS.screenshots.max_bytes) fail('screenshots/' + n + ' is ' + size + ' bytes, over 256 KiB');
    }
  }
  if (failures.length > 0) {
    console.error('Hand-in refused: ' + failures.length + ' cap(s) broken.');
    process.exit(1);
  }

  // Fresh output directory, then a byte-for-byte copy of both folders.
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(gameDir, join(outDir, 'game'), { recursive: true });
  cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

  // The dossier, byte for byte what the library writes from the copy.
  const dossier = buildDossier(outDir, CAPS);
  if (dossier.length > 1.5 * 1024 * 1024) fail('dossier.json is ' + dossier.length + ' bytes, over 1.5 MiB');
  if (failures.length > 0) {
    console.error('Hand-in refused: ' + failures.length + ' cap(s) broken.');
    process.exit(1);
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  const shotNames = readdirSync(join(outDir, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  const gameTree = walk(join(outDir, 'game'));
  console.log('Ember Ridge GP handed in to ' + outDir);
  console.log('  game/: ' + gameTree.entries + ' entries, ' + gameTree.bytes + ' bytes');
  console.log('  screenshots/: ' + shotNames.join(', '));
  console.log('  dossier.json: ' + dossier.length + ' bytes');
}

main();

// Notes for the next reader:
// - The output directory is wiped and rebuilt on every run, so a stale
//   file from an earlier hand-in can never leak into the next one.
// - Nothing here reads the network, the clock, or a random source, so
//   two runs over the same repository write the same bytes.
// - The dossier cap of 1.5 MiB is checked after buildDossier returns,
//   because only the library knows the dossier's true size.
