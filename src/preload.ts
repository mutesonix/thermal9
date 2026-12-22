import files from 'virtual:asset-manifest';
import { musicDownloaded, soundsDownloaded } from './game/audio';
import { IS_PHONE, LITE_RENDER } from './game/device';

/**
 * Downloads every game file before the menu opens. The list is generated from public/ at build time
 * (vite.config.ts → asset-manifest), so a new model, picture or sound is picked up without editing anything.
 * Files land in the browser's HTTP cache (public/_headers keeps them for a week), where the real loaders
 * find them; pictures are also decoded and kept alive, so no screen pops in half-drawn.
 */
export type AssetGroupId = 'models' | 'images' | 'sound';
export interface AssetProgress {
  done: number;
  total: number;
}
export type AssetState = Record<AssetGroupId, AssetProgress>;

const IMAGE = /\.(png|jpe?g|webp|svg)$/i;
/** packs the renderer never loads on touch devices (see DroneRenderer.loadGlbWorld) */
const skipped = (url: string) => (IS_PHONE && url.endsWith('/forest.glb')) || (LITE_RENDER && url.endsWith('/street_props.glb'));

const wanted = files.filter(([url]) => !skipped(url));
const bytesOf = (test: (url: string) => boolean) => wanted.reduce((s, [url, b]) => (test(url) ? s + b : s), 0);
const isSound = (url: string) => /\.(mp3|wav|ogg)$/i.test(url);
const isModel = (url: string) => url.startsWith('/models/');

/** every rigged character in public/models/mission0/chars that has its pixel texture (Character_*.fbx + .png) */
export const PSX_CHARACTERS = files
  .map(([url]) => /^\/models\/mission0\/chars\/(Character_\w+)\.fbx$/.exec(url)?.[1])
  .filter((n): n is string => !!n && files.some(([url]) => url.endsWith(`/${n}.png`)));

/** decoded pictures: holding them stops the browser throwing them away before their screen opens */
const keep: HTMLImageElement[] = [];

async function download(url: string, onBytes: (n: number) => void) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  if (!res.body) {
    onBytes((await res.arrayBuffer()).byteLength);
    return;
  }
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    onBytes(value.byteLength);
  }
}

async function decodeImage(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  keep.push(img);
}

/** One file; its share of the bar always ends exactly full, also after a retry or a failure (the game has fallbacks) */
async function fetchOne(url: string, size: number, onBytes: (n: number) => void) {
  let counted = 0;
  const count = (n: number) => {
    const add = Math.min(n, size - counted);
    counted += add;
    if (add > 0) onBytes(add);
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (IMAGE.test(url) && !isModel(url)) await decodeImage(url);
      else await download(url, count);
      break;
    } catch (e) {
      if (attempt) console.warn('[preload] skipped', url, e);
    }
  }
  count(size);
}

export interface Preload {
  /** every 3D model and its textures are in the cache */
  models: Promise<void>;
  all: Promise<void>;
  onProgress: (fn: (s: AssetState) => void) => () => void;
}

let running: Preload | null = null;
/** Start downloading (once per page); later calls return the same run */
export function startPreload(): Preload {
  if (running) return running;
  const state: AssetState = {
    models: { done: 0, total: bytesOf(isModel) },
    images: { done: 0, total: bytesOf((u) => !isModel(u) && !isSound(u)) },
    sound: { done: 0, total: bytesOf(isSound) },
  };
  const listeners = new Set<(s: AssetState) => void>();
  const emit = () => listeners.forEach((fn) => fn(state));

  const run = async (group: 'models' | 'images', list: typeof wanted, lanes: number) => {
    const queue = [...list];
    const lane = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        await fetchOne(f[0], f[1], (n) => {
          state[group].done += n;
          emit();
        });
      }
    };
    await Promise.all(Array.from({ length: lanes }, lane));
  };

  // sound effects and music have their own downloaders in game/audio.ts: count their files
  const parts = { sfx: 0, music: 0 };
  const sounds = (part: 'sfx' | 'music') => (done: number, total: number) => {
    parts[part] = total ? done / total : 1;
    const music = bytesOf((u) => u.startsWith('/assets/music/'));
    state.sound.done = parts.music * music + parts.sfx * (state.sound.total - music);
    emit();
  };

  const models = run('models', wanted.filter(([u]) => isModel(u)), 4);
  const all = Promise.all([
    models,
    run('images', wanted.filter(([u]) => !isModel(u) && !isSound(u)), 2),
    soundsDownloaded(sounds('sfx')),
    musicDownloaded(sounds('music')),
  ]).then(() => undefined);

  running = {
    models,
    all,
    onProgress(fn) {
      listeners.add(fn);
      fn(state);
      return () => listeners.delete(fn);
    },
  };
  return running;
}
