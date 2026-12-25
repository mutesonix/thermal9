// The game's version number. It goes up by one with every update merged to main, and nobody edits a file for it:
//   package.json "version" (0.34.0) + how many updates main has had since the commit in "versionFrom" -> 0.34.7
// Used by vite.config.ts (web game) and scripts/pc-release-prepare.ts (Windows build). See docs/DESKTOP_RELEASE.md.
//   bun scripts/app-version.ts   prints it
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' }).trim();

/** Merges (or direct commits) on this branch since `from`; null when the git history is not there */
function updatesSince(from: string): number | null {
  try {
    // Build machines download only the newest commit. Get the rest of the history, without any files.
    if (git('rev-parse', '--is-shallow-repository') === 'true' && (process.env.CI || process.env.WORKERS_CI)) {
      git('fetch', '--quiet', '--unshallow', '--no-tags', '--filter=tree:0', 'origin', git('rev-parse', 'HEAD'));
    }
    git('merge-base', '--is-ancestor', from, 'HEAD');
    return Number(git('rev-list', '--count', '--first-parent', `${from}..HEAD`));
  } catch (err) {
    console.warn(`[version] cannot count updates since ${from}: ${err instanceof Error ? err.message : err}`);
    return null;
  }
}

export function appVersion(): string {
  // the Windows build has already picked its number
  if (process.env.THERMAL_VERSION) return process.env.THERMAL_VERSION;
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string; versionFrom: string };
  const [major, minor, patch] = pkg.version.split('.').map(Number);
  return `${major}.${minor}.${patch + (updatesSince(pkg.versionFrom) ?? 0)}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(appVersion());
