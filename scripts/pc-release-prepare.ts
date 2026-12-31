// Prepares a PC build in GitHub Actions (.github/workflows/release-pc.yml).
// Picks the version, writes it to package.json (Tauri reads it from there) and to
// THERMAL_VERSION (the in-game label reads that), and writes
// src-tauri/tauri.ci.conf.json with the settings that only apply to this run.
//
// Environment: INPUT_VERSION (optional, "0.34.0" or "v0.34.0"), PUBKEY, GITHUB_EVENT_NAME, GITHUB_REF_TYPE,
// GITHUB_REF_NAME, GITHUB_REPOSITORY, GITHUB_TOKEN, GITHUB_OUTPUT, GITHUB_ENV. Set by the workflow.
import fs from 'node:fs';
import { appVersion } from './app-version';

type Release = { tag_name: string; draft: boolean };

const env = process.env;
const fail = (msg: string): never => {
  console.log(`::error::${msg}`);
  process.exit(1);
};

const parse = (v: string) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim())?.slice(1).map(Number) ?? null;
const compare = (a: number[], b: number[]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const highest = (list: (number[] | null)[]) =>
  list.reduce<number[] | null>((top, v) => (v && (!top || compare(v, top) > 0) ? v : top), null);

async function api<T>(path: string): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}/${path}?per_page=100&page=${page}`, {
      headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
    });
    if (!res.ok) fail(`GitHub API ${path}: HTTP ${res.status}`);
    const rows = (await res.json()) as T[];
    all.push(...rows);
    if (rows.length < 100) return all;
  }
}

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')) as { version: string };
const auto = appVersion(); // the number the web game shows for this commit
const own = parse(auto) ?? fail(`version "${auto}" is not x.y.z`);
const isRelease = env.GITHUB_EVENT_NAME !== 'pull_request';
let version = own;

if (isRelease) {
  const releases = await api<Release>('releases');
  const tags = await api<{ name: string }>('tags');
  const isTagPush = env.GITHUB_REF_TYPE === 'tag';
  const asked = isTagPush ? env.GITHUB_REF_NAME : env.INPUT_VERSION?.trim();

  if (asked) {
    version = parse(asked) ?? fail(`"${asked}" is not a version. Use x.y.z, for example 0.34.1`);
    const taken = [...releases.map((r) => r.tag_name), ...(isTagPush ? [] : tags.map((t) => t.name))];
    if (!isTagPush && taken.some((t) => { const p = parse(t); return p && compare(p, version) === 0; })) {
      fail(`v${version.join('.')} already exists. Leave the version empty to get the next free number.`);
    }
  } else {
    // normally the same number as the web game; the next free one when this commit was released before
    const used = highest([...releases.map((r) => r.tag_name), ...tags.map((t) => t.name)].map(parse));
    if (used && compare(own, used) <= 0) version = [used[0], used[1], used[2] + 1];
  }

  // the game only offers an update when the number goes up
  const live = highest(releases.filter((r) => !r.draft).map((r) => parse(r.tag_name)));
  if (live && compare(version, live) <= 0) {
    fail(`v${version.join('.')} is not newer than the published v${live.join('.')}, so players would never get it.`);
  }
  if (!env.PUBKEY) fail('Repository variable TAURI_SIGNING_PUBLIC_KEY is missing (docs/DESKTOP_RELEASE.md, part 1).');
}

const v = version.join('.');
pkg.version = v;
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');

// Pull requests only prove that the build works: no signing key, no update files.
const config = isRelease
  ? { plugins: { updater: { pubkey: env.PUBKEY } } }
  : { bundle: { createUpdaterArtifacts: false } };
fs.writeFileSync('src-tauri/tauri.ci.conf.json', JSON.stringify(config));

if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT, `version=${v}\ntag=${isRelease ? `v${v}` : ''}\n`);
if (env.GITHUB_ENV) fs.appendFileSync(env.GITHUB_ENV, `THERMAL_VERSION=${v}\n`);
console.log(`THERMAL-9 PC build: ${v}${isRelease ? '' : ' (pull request check, no release)'}`);
