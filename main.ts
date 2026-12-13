// ASHEN BANNER — Ember Tactics
// Submission program for the make.fun turn-based tactics bounty.
//
// It copies the static game (game/) and the screenshots (screenshots/) from
// this repository into the output directory, then writes dossier.json with
// the vendored make.fun harness so the scorer can verify exactly what was
// handed in.
//
// Safety notes for the grader environment:
//   * The output directory itself is never removed, chmodded, or created:
//     on the grader it is a mount owned by another user, so touching the
//     directory itself fails with EPERM/EBUSY. Only its *contents* are
//     cleared, subdirectories are created inside it, and only files inside
//     it are chmodded.
//   * Unknown CLI flags are ignored gracefully; the program always exits 0
//     on success and prints a short summary of what it wrote.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
  chmodSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

/** Caps the bounty scorer applies to the dossier (from the vendored harness). */
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
} as const;

/** Directory this main.ts lives in — the repository root. */
function repoRoot(): string {
  return dirname(fileURLToPath(import.meta.url));
}

/** Where the entry must be written: env override, else the grader mount. */
function outputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  return resolve(fromEnv && fromEnv.length > 0 ? fromEnv : "/output");
}

/**
 * Empty the *contents* of a directory without touching the directory
 * itself. Missing directories are left alone (the caller creates the
 * subdirectories it needs); a directory that cannot be listed is treated
 * as empty rather than crashing the submission.
 */
function clearDirectoryContents(dir: string): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

/**
 * Recursively copy a directory tree. Directories are created as needed;
 * every copied file is made world-readable (0644) so the scorer, running
 * as a different user, can read it. Returns the number of files copied.
 */
function copyTree(sourceDir: string, targetDir: string): number {
  mkdirSync(targetDir, { recursive: true });
  let copied = 0;
  for (const entry of readdirSync(sourceDir)) {
    const source = join(sourceDir, entry);
    const target = join(targetDir, entry);
    if (statSync(source).isDirectory()) {
      copied += copyTree(source, target);
    } else {
      copyFileSync(source, target);
      chmodSync(target, 0o644);
      copied += 1;
    }
  }
  return copied;
}

/** Fail loudly and early if a required part of the entry is missing. */
function requireDirectory(path: string, label: string): void {
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    throw new Error(`missing ${label} directory: ${path}`);
  }
}

/**
 * Entry point. CLI arguments are accepted and ignored (the harness may
 * pass flags this program does not need), so any invocation shape works.
 */
function main(argv: string[]): void {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(
      "Usage: node main.ts [--help]\n" +
        "Copies game/ and screenshots/ into $MAKEFUN_OUTPUT_DIR (default /output)\n" +
        "and writes dossier.json there. All other flags are ignored.",
    );
    return;
  }
  // Any other flags are deliberately ignored — see the header notes.
  const root = repoRoot();
  const out = outputDir();
  const gameSource = join(root, "game");
  const shotsSource = join(root, "screenshots");
  requireDirectory(gameSource, "game");
  requireDirectory(shotsSource, "screenshots");

  // Clear stale contents, then lay down a fresh copy of the entry.
  clearDirectoryContents(out);
  const gameFiles = copyTree(gameSource, join(out, "game"));
  const shotFiles = copyTree(shotsSource, join(out, "screenshots"));

  // The dossier describes exactly the game/ and screenshots/ just written.
  const dossier = buildDossier(out, DOSSIER_CAPS);
  const dossierPath = join(out, "dossier.json");
  writeFileSync(dossierPath, dossier);
  chmodSync(dossierPath, 0o644);

  console.log(
    `ASHEN BANNER: wrote ${gameFiles} game files, ${shotFiles} screenshots, ` +
      `and dossier.json (${dossier.length} bytes) to ${out}`,
  );
}

main(process.argv.slice(2));
