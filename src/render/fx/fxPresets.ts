/**
 * FX presets: every tunable number of explosions, fire and smoke, kept as data instead of code.
 *
 * Sources, later ones win:
 *   1. DEFAULT_FX below (the look the code shipped with; all multipliers are 1)
 *   2. /fx/presets.json (public/fx/presets.json, committed to the repo: what every player gets)
 *   3. localStorage "thermal9.fx.override" (written by the FX Editor in this browser, for testing)
 *
 * The FX Editor (fx-editor.html, a separate app) writes 2 when it runs on the local dev server and
 * 3 everywhere. A game open in another tab of the same browser picks up an editor save instantly
 * (storage event + BroadcastChannel), so tuning is live.
 *
 * Multipliers are 1 = shipped look. Colours are hex strings ("#8e8e8e").
 */

export type ExplosionVariant = 'grenade' | 'he' | 'cluster' | 'thermo';
export type FireKind = 'molotov' | 'napalm' | 'spread';

export interface ExplosionPreset {
  /** blast radius (everything scales with it) */
  size: number;
  /** fireball size */
  fireballSize: number;
  /** how hot / long the white-yellow core burns */
  fireballHeat: number;
  /** how long the clouds hang before they fade */
  smokeLife: number;
  /** cloud and haze opacity */
  smokeOpacity: number;
  /** how many ground dust clouds roll out */
  dust: number;
  /** debris chunk count */
  debris: number;
  /** debris throw speed */
  debrisSpeed: number;
  /** smoke-trailed fragments count */
  sparks: number;
  /** how long the fragment smoke ribbons hang */
  sparkTrail: number;
  /** flash light strength */
  flash: number;
  /** camera shake */
  shake: number;
  /** shockwave ring size */
  shockwave: number;
  /** scorch mark size */
  scorch: number;
  /** smoke colour on visible-light sensors (CCTV / NVG) */
  smokeColor: string;
  /** dust colour on visible-light sensors */
  dustColor: string;
  /** smoke shade on FLIR */
  smokeColorThermal: string;
}

export interface FirePreset {
  /** flame height */
  flameHeight: number;
  /** flame width */
  flameWidth: number;
  /** flame brightness */
  brightness: number;
  /** flipbook playback speed */
  speed: number;
  /** glowing embers under the flames */
  embers: number;
  /** smoke puffs per second */
  smokeRate: number;
  /** smoke puff size */
  smokeSize: number;
  /** how long the smoke hangs */
  smokeLife: number;
  /** smoke opacity */
  smokeOpacity: number;
  /** how far the smoke rises */
  smokeRise: number;
  /** orange flicker light strength (NVG / CCTV) */
  light: number;
  /** smoke colour on visible-light sensors */
  smokeColor: string;
  /** smoke shade on FLIR */
  smokeColorThermal: string;
}

export interface SmokePreset {
  /** fragment smoke ribbon width */
  trailWidth: number;
  /** fragment smoke ribbon opacity */
  trailOpacity: number;
  /** fragment hot head size */
  trailHead: number;
  /** ribbon colour on visible-light sensors */
  trailColor: string;
  /** ribbon colour on FLIR */
  trailColorThermal: string;
  /** gun smoke amount (muzzle plume opacity) */
  gunSmoke: number;
}

export interface AirPreset {
  /** breeze strength */
  wind: number;
  /** how much the air swirls (curl noise) */
  turbulence: number;
  /** how hard a blast shoves smoke, fire, fog and paper */
  blast: number;
  /** glow of smoke lit by fires and blasts */
  scatter: number;
  /** light shafts round fires and blasts */
  shafts: number;
  /** thickness of volumetric blasts (big HE); 0 = the clouds of the other explosions instead */
  volume: number;
}

export interface FxPresets {
  version: 1;
  explosion: Record<ExplosionVariant, ExplosionPreset>;
  fire: Record<FireKind, FirePreset>;
  smoke: SmokePreset;
  air: AirPreset;
}

const ex = (smoke = '#3a3531', dust = '#5e5446'): ExplosionPreset => ({
  size: 1,
  fireballSize: 1,
  fireballHeat: 1,
  smokeLife: 1,
  smokeOpacity: 1,
  dust: 1,
  debris: 1,
  debrisSpeed: 1,
  sparks: 1,
  sparkTrail: 1,
  flash: 1,
  shake: 1,
  shockwave: 1,
  scorch: 1,
  smokeColor: smoke,
  dustColor: dust,
  smokeColorThermal: '#a4a4a4',
});

const fi = (): FirePreset => ({
  flameHeight: 1,
  flameWidth: 1,
  brightness: 1,
  speed: 1,
  embers: 1,
  smokeRate: 1,
  smokeSize: 1,
  smokeLife: 1,
  smokeOpacity: 1,
  smokeRise: 1,
  light: 1,
  smokeColor: '#221e1b',
  smokeColorThermal: '#b0b0b0',
});

export const DEFAULT_FX: FxPresets = {
  version: 1,
  explosion: {
    grenade: ex(),
    he: ex(),
    cluster: ex(),
    thermo: ex(),
  },
  fire: { molotov: fi(), napalm: fi(), spread: fi() },
  smoke: {
    trailWidth: 1,
    trailOpacity: 1,
    trailHead: 1,
    trailColor: '#6c6862',
    trailColorThermal: '#c4c4c4',
    gunSmoke: 1,
  },
  air: { wind: 1, turbulence: 1, blast: 1, scatter: 1, shafts: 1, volume: 1 },
};

export const FX_JSON_URL = '/fx/presets.json';
export const FX_OVERRIDE_KEY = 'thermal9.fx.override';
const CHANNEL = 'thermal9-fx';

const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

/** deep-merge known keys only, so an old / hand-edited file can never break the game */
function mergeInto(target: Record<string, unknown>, src: unknown) {
  if (!src || typeof src !== 'object') return;
  for (const k of Object.keys(target)) {
    const v = (src as Record<string, unknown>)[k];
    if (v === undefined) continue;
    const t = target[k];
    if (t && typeof t === 'object') mergeInto(t as Record<string, unknown>, v);
    else if (typeof t === 'number' && typeof v === 'number' && Number.isFinite(v)) target[k] = v;
    else if (typeof t === 'string' && typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) target[k] = v;
  }
}

export function normalizeFx(src: unknown): FxPresets {
  const out = clone(DEFAULT_FX);
  mergeInto(out as unknown as Record<string, unknown>, src);
  return out;
}

/** the live presets the renderer reads every time it spawns an effect */
export const FX: FxPresets = clone(DEFAULT_FX);
let filePresets: FxPresets = clone(DEFAULT_FX);
const listeners = new Set<() => void>();

function setLive(p: FxPresets) {
  const n = normalizeFx(p);
  (Object.keys(n) as (keyof FxPresets)[]).forEach((k) => {
    (FX as unknown as Record<string, unknown>)[k] = n[k];
  });
  listeners.forEach((fn) => fn());
}

export function onFxChange(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function readOverride(): FxPresets | null {
  try {
    const raw = localStorage.getItem(FX_OVERRIDE_KEY);
    return raw ? normalizeFx(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** presets as shipped in the repo file (without this browser's override) */
export function filePresetsSnapshot() {
  return clone(filePresets);
}

let started = false;
/** game + editor: load the shared JSON, apply this browser's override, then follow editor saves live */
export async function loadFxPresets(): Promise<FxPresets> {
  try {
    const res = await fetch(FX_JSON_URL, { cache: 'no-cache' });
    if (res.ok) filePresets = normalizeFx(await res.json());
  } catch {
    /* offline or missing file: shipped defaults */
  }
  setLive(readOverride() ?? filePresets);
  if (!started && typeof window !== 'undefined') {
    started = true;
    (window as unknown as Record<string, unknown>).__thermalFx = FX; // read-only peek for debugging / scripted checks
    window.addEventListener('storage', (e) => {
      if (e.key === FX_OVERRIDE_KEY) setLive(readOverride() ?? filePresets);
    });
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(CHANNEL);
      ch.onmessage = (e) => {
        const d = e.data as { type: string; presets?: FxPresets };
        if (d.type === 'file' && d.presets) filePresets = normalizeFx(d.presets);
        setLive(readOverride() ?? filePresets);
      };
    }
  }
  return clone(FX);
}

/** editor: show these values right now in this tab (no save) */
export function previewFx(p: FxPresets) {
  setLive(p);
}

/** editor: keep these values in this browser; every open game tab switches to them */
export function saveFxOverride(p: FxPresets) {
  localStorage.setItem(FX_OVERRIDE_KEY, JSON.stringify(normalizeFx(p)));
  broadcast({ type: 'override' });
}

export function clearFxOverride() {
  localStorage.removeItem(FX_OVERRIDE_KEY);
  broadcast({ type: 'override' });
}

/** editor: the shared JSON file was rewritten on disk (dev server) */
export function announceFxFile(p: FxPresets) {
  filePresets = normalizeFx(p);
  broadcast({ type: 'file', presets: filePresets });
}

function broadcast(msg: unknown) {
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    const ch = new BroadcastChannel(CHANNEL);
    ch.postMessage(msg);
    ch.close();
  }
}

/** '#rrggbb' -> 0xrrggbb */
export const hex = (s: string) => parseInt(s.slice(1), 16);
