// Emberdeep — The Lantern Maze: hand-in program (Node 22, standard library only).
// Copies this repository's game/ and screenshots/ folders into the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes
// dossier.json there with the vendored make.fun library. The copy is sorted
// and timestamp-free, so two runs write identical bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Gate caps from the competition rules: dossier text, screenshot count/size,
// and the game tree's entry, byte, and path-length limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): string[] {
  const from = join(root, name);
  const to = join(outDir, name);
  mkdirSync(to, { recursive: true });
  if (!existsSync(from)) {
    console.error(`emberdeep: warning: ${name}/ is missing beside main.ts`);
    return [];
  }
  cpSync(from, to, { recursive: true });
  // Sorted listing keeps the hand-in log deterministic across runs.
  return readdirSync(to).sort();
}

mkdirSync(outDir, { recursive: true });
const gameEntries = copyTree('game');
const shotEntries = copyTree('screenshots');
if (shotEntries.length < 3 || shotEntries.length > 4) {
  console.error(`emberdeep: warning: screenshots/ holds ${shotEntries.length} files, the gate wants 3 or 4`);
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(
    `emberdeep: handed in game (${gameEntries.join(', ')}), ` +
    `screenshots (${shotEntries.join(', ')}), dossier ${dossier.length} bytes`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`emberdeep: dossier refused: ${err.message}`);
    console.error('emberdeep: fix the named cap or file, then run again; no dossier.json was written');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
