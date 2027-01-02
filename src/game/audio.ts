import type { WeaponCategory } from '../config/balance';
import { LITE_RENDER } from './device';

// Recorded SFX (public/assets/sounds). Synth fallbacks are used until a sample has decoded, or if a file is missing.
const SFX_BASE = '/assets/sounds/';
// Gunfire + reloads: "Snake's Authentic Gun Sounds" (Tawan, 2026-12-18), real outdoor recordings per calibre.
// Each pool holds single reports cut from the pack's Single / Double Tap / Burst / Spray takes (the last shot
// with its natural tail), so full-auto fire round-robins through different real shots. See docs/AUDIO.md.
const g = (pre: string, n: number) => Array.from({ length: n }, (_, i) => `guns/gun_${pre}_${i + 1}.mp3`);
const SAMPLE_FILES = {
  gun22: g('22lr', 4), // handguns / SMGs, pitched down per weapon to read as 9 mm / .45
  gun556: g('556', 5), // 5.56 rifles + M249
  gun762: g('762', 4), // 7.62x39 recording: AK-74 / RPK (pitched up) and the 6.8 mm Spear (pitched down)
  gun54r: g('54r', 4), // 7.62x54R: PKM, SR-25, and the .50s pitched down
  shotgun: ['gun_default1.mp3', 'gun_default2.mp3', 'gun_default3.mp3'], // the pack has no shotgun
  launcher: ['gun_grenadelauncher.mp3'],
  reloadAR: ['guns/reload_ar.mp3'],
  reloadAK: ['guns/reload_ak.mp3'],
  reloadPistol: ['guns/reload_pistol.mp3'],
  reloadDMR: ['guns/reload_dmr.mp3'],
  reloadPump: ['guns/reload_pump.mp3'],
  reloadBreach: ['guns/reload_breach.mp3'],
  explosion: ['impact_explosion.mp3'],
  explosionLarge: ['impact_grenadelauncher.mp3', 'impact_launcher.mp3'],
  a10: ['skill_a10.mp3'],
  hit: ['hit1.mp3', 'hit2.wav', 'hit3.wav'],
  // interface: one designed set, rendered by tools/ui-sounds/make.py (no samples, no licence), see docs/AUDIO.md
  waveStart: ['ui/sting_start.mp3'],
  gameOver: ['ui/sting_lost.mp3'],
  upgrade: ['ui/sting_upgrade.mp3'],
  merge: ['ui/sting_merge.mp3'],
  gunReveal: ['ui/sting_gun.mp3'],
  uiPress: ['ui/key_press_1.wav', 'ui/key_press_2.wav'],
  uiTap: ['ui/key_tap_1.wav', 'ui/key_tap_2.wav', 'ui/key_tap_3.wav'],
  uiTab: ['ui/key_tab_1.wav', 'ui/key_tab_2.wav'],
  uiGo: ['ui/key_go.wav'],
  uiBack: ['ui/key_back.wav'],
  uiDeny: ['ui/key_deny.wav'],
  uiNotch: ['ui/key_notch.wav'],
  uiHover: ['ui/key_hover.wav'],
  ambient: ['ambient_bg.mp3'],
} as const satisfies Record<string, readonly string[]>;
type SampleKey = keyof typeof SAMPLE_FILES;
/** Interface stingers and menu music stay clean; everything else is heard through the camera feed */
const UI_KEYS = new Set<SampleKey>(['waveStart', 'gameOver', 'upgrade', 'merge', 'gunReveal', 'uiPress', 'uiTap', 'uiTab', 'uiGo', 'uiBack', 'uiDeny', 'uiNotch', 'uiHover']);
/** button feedback, played by src/uiFeel.ts */
export type UiSound = 'press' | 'tap' | 'tab' | 'go' | 'back' | 'deny' | 'notch' | 'hover';
const UI_SOUND: Record<UiSound, { key: SampleKey; vol: number }> = {
  press: { key: 'uiPress', vol: 0.22 },
  tap: { key: 'uiTap', vol: 0.47 },
  tab: { key: 'uiTab', vol: 0.3 },
  go: { key: 'uiGo', vol: 0.8 },
  back: { key: 'uiBack', vol: 0.45 },
  deny: { key: 'uiDeny', vol: 0.6 },
  notch: { key: 'uiNotch', vol: 0.12 },
  hover: { key: 'uiHover', vol: 0.07 },
};

type GunKey = 'gun22' | 'gun556' | 'gun762' | 'gun54r' | 'shotgun' | 'launcher';
type ReloadKey = 'reloadAR' | 'reloadAK' | 'reloadPistol' | 'reloadDMR' | 'reloadPump' | 'reloadBreach';
/** How each gun sounds: sample pool, playback rate (pitch = calibre/barrel), mix level, open-ground echo send */
interface GunVoice {
  key: GunKey;
  rate: number;
  vol: number;
  echo: number;
  reload: ReloadKey;
  reloadRate?: number;
}
const CATEGORY_VOICE: Record<WeaponCategory, GunVoice> = {
  HANDGUN: { key: 'gun22', rate: 0.82, vol: 0.8, echo: 0.28, reload: 'reloadPistol' },
  SMG: { key: 'gun22', rate: 0.86, vol: 0.82, echo: 0.3, reload: 'reloadAR', reloadRate: 1.08 },
  AR: { key: 'gun556', rate: 1, vol: 0.8, echo: 0.36, reload: 'reloadAR' },
  SHOTGUN: { key: 'shotgun', rate: 1, vol: 0.9, echo: 0.42, reload: 'reloadPump' },
  SNIPER: { key: 'gun54r', rate: 1, vol: 0.9, echo: 0.5, reload: 'reloadDMR' },
  LMG: { key: 'gun556', rate: 0.96, vol: 0.82, echo: 0.4, reload: 'reloadAK', reloadRate: 0.92 },
  LAUNCHER: { key: 'launcher', rate: 1, vol: 0.75, echo: 0.3, reload: 'reloadBreach' },
};
/** Per-weapon overrides (weapon ids from src/config/balance.ts) */
const WEAPON_VOICE: Record<string, Partial<GunVoice>> = {
  M9A4: { rate: 0.8 },
  SAK357: { key: 'gun762', rate: 0.82, vol: 0.92, echo: 0.55, reload: 'reloadBreach', reloadRate: 1.1 }, // .357 from a long barrel
  VEC: { rate: 0.74, vol: 0.86 }, // .45 ACP: lower, thicker
  H416: { rate: 0.98 },
  AK74: { key: 'gun762', rate: 1.07, reload: 'reloadAK' },
  RPK: { key: 'gun762', rate: 1.04, vol: 0.84 },
  SPEAR: { key: 'gun762', rate: 0.9, vol: 0.88, echo: 0.44 },
  PKM: { key: 'gun54r', rate: 1, vol: 0.88, echo: 0.46 },
  M2: { key: 'gun54r', rate: 0.76, vol: 1.02, echo: 0.6 },
  M82: { key: 'gun54r', rate: 0.74, vol: 1.05, echo: 0.65, reloadRate: 0.88 },
  CG84: { rate: 0.85, vol: 0.85, echo: 0.45 },
};
function gunVoice(category: WeaponCategory, weaponId?: string): GunVoice {
  const base = CATEGORY_VOICE[category] ?? CATEGORY_VOICE.AR;
  const o = weaponId ? WEAPON_VOICE[weaponId] : undefined;
  return o ? { ...base, ...o } : base;
}

/** Player volume settings (0..1 slider positions), saved in localStorage */
export type VolumeChannel = 'master' | 'sfx' | 'music';
export type VolumeSettings = Record<VolumeChannel, number>;
const VOLUME_KEY = 'thermal9.audio.v1';
const DEFAULT_VOLUMES: VolumeSettings = { master: 1, sfx: 1, music: 0.85 };
function loadVolumes(): VolumeSettings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(VOLUME_KEY) : null;
    const v = raw ? (JSON.parse(raw) as Partial<VolumeSettings>) : {};
    const clamp = (x: unknown, d: number) => (typeof x === 'number' && isFinite(x) ? Math.min(1, Math.max(0, x)) : d);
    return { master: clamp(v.master, DEFAULT_VOLUMES.master), sfx: clamp(v.sfx, DEFAULT_VOLUMES.sfx), music: clamp(v.music, DEFAULT_VOLUMES.music) };
  } catch {
    return { ...DEFAULT_VOLUMES };
  }
}
/** Slider position -> gain. Squared, so the slider feels even to the ear (50% is about -12 dB). */
const sliderGain = (v: number) => v * v;
/**
 * Loudness reference for one-shots: every decoded sample is scaled so its loudest 300 ms reaches this RMS.
 * The source files range from -28 dB (pistol, upgrade chime) to -6 dB (game-over sting); after this every
 * call site's `vol` is a true mix level instead of compensating for how loud a file happened to be mastered.
 */
const REF_RMS = Math.pow(10, -12 / 20);
/** ...but never lift a sample's peak past 0 dBFS: very spiky sounds (a .22 crack, the upgrade chime) stay
 *  a bit under the reference instead of being driven into the feed's saturation stage. */
const PEAK_CAP = 1.0;
function loudness(buf: AudioBuffer) {
  const w = Math.max(1, Math.min(buf.length, Math.floor(buf.sampleRate * 0.3)));
  const n = buf.length;
  const sq = new Float32Array(n);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) sq[i] += (d[i] * d[i]) / buf.numberOfChannels;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) if (sq[i] > peak) peak = sq[i];
  let sum = 0;
  for (let i = 0; i < w; i++) sum += sq[i];
  let best = sum;
  for (let i = w; i < n; i++) {
    sum += sq[i] - sq[i - w];
    if (sum > best) best = sum;
  }
  return { rms: Math.sqrt(best / w), peak: Math.sqrt(peak) };
}

// Soundtrack (Tawan, 2026-12-18). Streamed through <audio> elements instead of decoded buffers: a 4-minute
// track decoded to PCM is ~100 MB, too much for phones. Each file is fetched whole into a blob first, so the
// service worker's cached copy plays fine (Safari's range requests for media break on cached responses).
const MUSIC_BASE = '/assets/music/';
export const MUSIC_FILES = {
  mainTheme: 'main-9th-hope.mp3', // title card + front end (the main theme, per Tawan)
  elegy: 'main-neon-elegy.mp3', // story intro shots (later: ending / credits)
  base: 'base-quiet-tension.mp3', // FOB base hub
  planning: 'base-tactical-planning.mp3', // campaign city map
  boss: 'boss-ostinato-of-dread.mp3', // mini-boss / district nest boss on the field
  bossMajor: 'boss-wall-of-noise.mp3', // major boss (endless boss waves, the Hive)
} as const;
export type MusicKey = keyof typeof MUSIC_FILES;
const MUSIC_URLS = new Map<MusicKey, Promise<string | null>>();
function musicUrl(key: MusicKey): Promise<string | null> {
  let p = MUSIC_URLS.get(key);
  if (!p) {
    p = fetch(MUSIC_BASE + MUSIC_FILES[key])
      .then((r) => (r.ok && !(r.headers.get('content-type') || '').includes('text/html') ? r.blob() : null))
      .then((b) => (b ? URL.createObjectURL(b) : null))
      .catch(() => null);
    MUSIC_URLS.set(key, p);
  }
  return p;
}
/** Download the whole soundtrack, one file at a time (the main theme first); used by the loading screen */
export async function musicDownloaded(onEach?: (done: number, total: number) => void): Promise<void> {
  const keys = Object.keys(MUSIC_FILES) as MusicKey[];
  for (let i = 0; i < keys.length; i++) {
    await musicUrl(keys[i]);
    onEach?.(i + 1, keys.length);
  }
}

// Start downloading every sample as soon as the page loads (no AudioContext needed for that), so
// the recorded sounds are ready by the first shot even over a slow Tailscale link. Small/critical
// files first; the big ambience/music beds last.
const PREFETCH = new Map<string, Promise<ArrayBuffer | null>>();
if (typeof window !== 'undefined') {
  const order = (Object.keys(SAMPLE_FILES) as SampleKey[]).sort(
    (a, b) => Number(a === 'ambient') - Number(b === 'ambient')
  );
  for (const key of order) {
    for (const file of SAMPLE_FILES[key]) {
      PREFETCH.set(
        file,
        fetch(SFX_BASE + file)
          .then((r) => (r.ok && !(r.headers.get('content-type') || '').includes('text/html') ? r.arrayBuffer() : null))
          .catch(() => null)
      );
    }
  }
}

/** Resolves once every sound file has been downloaded (used by the loading screen) */
export function soundsDownloaded(onEach?: (done: number, total: number) => void): Promise<void> {
  const all = [...PREFETCH.values()];
  let done = 0;
  return Promise.all(all.map((p) => p.finally(() => onEach?.(++done, all.length)))).then(() => undefined);
}

class SoundEngineImpl {
  private ctx: AudioContext | null = null;
  private shotNoiseBuffer: AudioBuffer | null = null;
  private boomNoiseBuffer: AudioBuffer | null = null;
  private lastShotTime = 0;
  private samples = new Map<SampleKey, { buf: AudioBuffer; norm: number }[]>();
  private master: GainNode | null = null;
  /** everything except the soundtrack (world SFX, UI stingers, ambience) */
  private sfxBus: GainNode | null = null;
  /** soundtrack only */
  private musicBus: GainNode | null = null;
  private volumes: VolumeSettings = loadVolumes();
  private activeShots = 0;
  private loop: { src: AudioBufferSourceNode; gain: GainNode; key: SampleKey } | null = null;
  private wantedLoop: SampleKey | null = null;
  private music = new Map<MusicKey, Promise<{ el: HTMLAudioElement; gain: GainNode } | null>>();
  private curMusic: MusicKey | null = null;
  private wantedMusic: { key: MusicKey | null; vol: number } = { key: null, vol: 0 };
  private musicToken = 0;
  /** a play() the browser refused (no user gesture yet): retried on the next tap / key */
  private blockedMusic: HTMLAudioElement | null = null;
  public muted = false;

  public init() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        // master gain -> compressor (as in wwz_project) so dense full-auto fire never clips
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.knee.value = 20;
        comp.ratio.value = 8;
        comp.attack.value = 0.002;
        comp.release.value = 0.2;
        comp.connect(this.ctx.destination);
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : sliderGain(this.volumes.master);
        this.master.connect(comp);
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = sliderGain(this.volumes.sfx);
        this.sfxBus.connect(this.master);
        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = sliderGain(this.volumes.music);
        this.musicBus.connect(this.master);
        this.buildFeedChain();
        this.buildNoiseBuffers();
        void this.loadSamples();
        const retry = () => {
          const el = this.blockedMusic;
          if (el && this.curMusic) el.play().then(() => (this.blockedMusic = null), () => {});
        };
        window.addEventListener('pointerdown', retry);
        window.addEventListener('keydown', retry);
        if (this.wantedMusic.key) this.playMusic(this.wantedMusic.key, this.wantedMusic.vol);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      this.ctx = null;
    }
  }

  /**
   * Signal path (everything heard "in the world" goes through the drone's camera mic):
   *
   *   world sfx ──┬──────────────────────────────► feed ─► HPF 170 ─► mid push 1.7k ─► LPF 4.2k ─► soft clip ─► master
   *               └─ echo send ─► open-field reverb (convolver) ──┘
   *                             └► slapback delay (treeline / buildings) ┘
   *   UI stingers + menu music ─────────────────────────────────────────────────────────────────────────► master
   */
  private feedIn: GainNode | null = null;
  private echoIn: GainNode | null = null;

  private buildFeedChain() {
    const ctx = this.ctx!;
    const feed = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 170;
    hp.Q.value = 0.6;
    const mid = ctx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = 1700;
    mid.Q.value = 0.8;
    mid.gain.value = 4;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4200;
    lp.Q.value = 0.5;
    // gentle tanh saturation: small camera mic/codec getting pushed by gunfire
    const clip = ctx.createWaveShaper();
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(1.8 * x) / Math.tanh(1.8);
    }
    clip.curve = curve;
    clip.oversample = '2x';
    const out = ctx.createGain();
    out.gain.value = 1.05; // makeup for the removed lows/highs
    feed.connect(hp).connect(mid).connect(lp).connect(clip).connect(out).connect(this.sfxBus!);
    this.feedIn = feed;

    // open-field tail: generated impulse response (no early walls, long low-passed decay)
    const echo = ctx.createGain();
    const verb = ctx.createConvolver();
    verb.buffer = this.buildFieldImpulse(LITE_RENDER ? 1.5 : 2.4);
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.55;
    echo.connect(verb).connect(verbOut).connect(feed);
    // slapback off the buildings/treeline across the open ground
    const slap = ctx.createDelay(1.0);
    slap.delayTime.value = 0.21;
    const slapFb = ctx.createGain();
    slapFb.gain.value = 0.3;
    const slapLp = ctx.createBiquadFilter();
    slapLp.type = 'lowpass';
    slapLp.frequency.value = 1900;
    const slapOut = ctx.createGain();
    slapOut.gain.value = 0.32;
    echo.connect(slap);
    slap.connect(slapLp);
    slapLp.connect(slapFb).connect(slap);
    slapLp.connect(slapOut).connect(feed);
    this.echoIn = echo;

    // faint mic hiss so the feed never sounds digitally silent
    const sr = ctx.sampleRate;
    const hissBuf = ctx.createBuffer(1, sr * 2, sr);
    const h = hissBuf.getChannelData(0);
    for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
    const hiss = ctx.createBufferSource();
    hiss.buffer = hissBuf;
    hiss.loop = true;
    const hissBp = ctx.createBiquadFilter();
    hissBp.type = 'bandpass';
    hissBp.frequency.value = 3200;
    hissBp.Q.value = 0.7;
    const hissG = ctx.createGain();
    hissG.gain.value = 0.004;
    hiss.connect(hissBp).connect(hissG).connect(this.sfxBus!);
    hiss.start();
  }

  /** Stereo outdoor tail: 30 ms pre-delay, a few sparse distant reflections, darkening exponential decay */
  private buildFieldImpulse(seconds: number) {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const ir = ctx.createBuffer(2, len, sr);
    const pre = Math.floor(sr * 0.03);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lpState = 0;
      for (let i = pre; i < len; i++) {
        const t = (i - pre) / sr;
        // the tail gets duller as it travels: one-pole lowpass whose cutoff falls over time
        const a = 0.25 + 0.7 * Math.min(1, t / seconds);
        lpState = lpState * a + (Math.random() * 2 - 1) * (1 - a);
        d[i] = lpState * Math.exp(-t / (seconds * 0.24)) * 1.6;
      }
      // discrete distant reflections (different per ear)
      for (const [ms, amp] of [[95, 0.5], [180, 0.35], [330, 0.25], [520, 0.15]] as const) {
        const at = pre + Math.floor(sr * (ms + (c ? 11 : 0)) / 1000);
        for (let k = 0; k < 220 && at + k < len; k++) d[at + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / 60);
      }
    }
    return ir;
  }

  private async loadSamples() {
    const ctx = this.ctx;
    if (!ctx) return;
    await Promise.all(
      (Object.keys(SAMPLE_FILES) as SampleKey[]).map(async (key) => {
        const bufs: { buf: AudioBuffer; norm: number }[] = [];
        for (const file of SAMPLE_FILES[key]) {
          try {
            const data = await (PREFETCH.get(file) ?? Promise.resolve(null));
            if (!data) continue;
            // decodeAudioData detaches the buffer; decode a copy so a retry stays possible
            const buf = await ctx.decodeAudioData(data.slice(0));
            // one-shots are loudness-matched (see REF_RMS); the ambience bed keeps its own level
            const l = loudness(buf);
            const norm = key === 'ambient' ? 1 : Math.min(4, Math.max(0.25, Math.min(REF_RMS / Math.max(1e-4, l.rms), PEAK_CAP / Math.max(1e-4, l.peak))));
            bufs.push({ buf, norm });
          } catch {
            /* missing / undecodable file */
          }
        }
        if (bufs.length) this.samples.set(key, bufs);
      })
    );
    if (this.wantedLoop) this.playLoop(this.wantedLoop);
  }

  /** One-shot sample with pitch/volume jitter; returns false if the sample isn't available */
  private playSample(key: SampleKey, vol: number, opts: { rate?: number; lowpass?: number; maxDur?: number; offset?: number; fadeIn?: number; echo?: number } = {}) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.master) return false;
    const bufs = this.samples.get(key);
    if (!bufs?.length) return false;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      const pick = bufs[Math.floor(Math.random() * bufs.length)];
      src.buffer = pick.buf;
      // interface sounds are tuned to each other, so they drift far less than gunfire does
      const drift = UI_KEYS.has(key) ? 0.01 : 0.04;
      src.playbackRate.value = (opts.rate ?? 1) * (1 - drift + Math.random() * drift * 2);
      const gain = this.ctx.createGain();
      gain.gain.value = vol * pick.norm * (0.9 + Math.random() * 0.16);
      let node: AudioNode = src;
      if (opts.lowpass) {
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = opts.lowpass;
        node.connect(f);
        node = f;
      }
      node.connect(gain);
      const world = !UI_KEYS.has(key) && this.feedIn;
      gain.connect(world ? this.feedIn! : this.sfxBus!);
      if (world && opts.echo && this.echoIn) {
        const send = this.ctx.createGain();
        send.gain.value = opts.echo;
        gain.connect(send).connect(this.echoIn);
      }
      if (opts.fadeIn) {
        const v = gain.gain.value;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(v, now + opts.fadeIn);
      }
      const buf = src.buffer!;
      // start() before stop(): stop() on a source that hasn't started throws, which used to silence every
      // sound that passed maxDur (the reload never played)
      src.start(now, Math.min(opts.offset ?? 0, Math.max(0, buf.duration - 0.05)));
      if (opts.maxDur) {
        gain.gain.setValueAtTime(gain.gain.value, now + opts.maxDur * 0.7);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + opts.maxDur);
        src.stop(now + opts.maxDur + 0.02);
      }
      return true;
    } catch {
      return false;
    }
  }

  /** Background bed (menu music / battlefield ambience); persists across calls, crossfades on change */
  public playLoop(key: SampleKey | null, vol = 0.22) {
    this.wantedLoop = key;
    if (!this.ctx || !this.master) return;
    if (this.loop && this.loop.key === key) return;
    const now = this.ctx.currentTime;
    if (this.loop) {
      const old = this.loop;
      old.gain.gain.setTargetAtTime(0, now, 0.4);
      old.src.stop(now + 2);
      this.loop = null;
    }
    const buf = key ? this.samples.get(key)?.[0]?.buf : undefined;
    if (!key || !buf || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(vol, now, 0.6);
    src.connect(gain);
    gain.connect(UI_KEYS.has(key) || !this.feedIn ? this.sfxBus! : this.feedIn);
    src.start(now);
    this.loop = { src, gain, key };
  }

  /** Soundtrack: crossfades to another track (null = silence); same track again only changes its volume */
  public playMusic(key: MusicKey | null, vol = 0.35) {
    this.wantedMusic = { key, vol };
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    if (key && key === this.curMusic) {
      void this.music.get(key)?.then((m) => m?.gain.gain.setTargetAtTime(vol, ctx.currentTime, 0.5));
      return;
    }
    const old = this.curMusic;
    if (old) {
      void this.music.get(old)?.then((m) => {
        if (!m) return;
        m.gain.gain.setTargetAtTime(0, now, 0.5);
        window.setTimeout(() => {
          if (this.curMusic !== old) m.el.pause();
        }, 2600);
      });
    }
    this.curMusic = key;
    const token = ++this.musicToken;
    if (!key) return;
    void this.musicTrack(key).then((m) => {
      if (!m || token !== this.musicToken) return;
      const t = ctx.currentTime;
      m.gain.gain.cancelScheduledValues(t);
      if (m.el.paused) {
        m.gain.gain.setValueAtTime(0, t);
        m.el.currentTime = 0;
      }
      m.gain.gain.setTargetAtTime(vol, t, 0.8);
      m.el.play().then(
        () => (this.blockedMusic = null),
        () => (this.blockedMusic = m.el)
      );
    });
  }

  private musicTrack(key: MusicKey) {
    let p = this.music.get(key);
    if (!p) {
      p = musicUrl(key).then((url) => {
        if (!url || !this.ctx || !this.master) return null;
        const el = new Audio();
        el.src = url;
        el.loop = true;
        el.preload = 'auto';
        // through Web Audio, so the master mute / compressor apply (iOS ignores HTMLMediaElement.volume)
        const src = this.ctx.createMediaElementSource(el);
        const gain = this.ctx.createGain();
        gain.gain.value = 0;
        src.connect(gain);
        gain.connect(this.musicBus ?? this.master);
        return { el, gain };
      });
      this.music.set(key, p);
    }
    return p;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : sliderGain(this.volumes.master), this.ctx.currentTime, 0.05);
  }

  public getVolumes(): VolumeSettings {
    return { ...this.volumes };
  }

  /** Settings sliders: master / SFX / soundtrack, 0..1. Applied live and remembered on this device. */
  public setVolume(channel: VolumeChannel, v: number) {
    this.volumes = { ...this.volumes, [channel]: Math.min(1, Math.max(0, v)) };
    try {
      localStorage.setItem(VOLUME_KEY, JSON.stringify(this.volumes));
    } catch {
      /* private mode */
    }
    const ctx = this.ctx;
    if (!ctx) return;
    const node = channel === 'master' ? this.master : channel === 'sfx' ? this.sfxBus : this.musicBus;
    if (!node || (channel === 'master' && this.muted)) return;
    node.gain.setTargetAtTime(sliderGain(this.volumes[channel]), ctx.currentTime, 0.03);
  }

  /** Short sample of one channel so the player hears the slider (a rifle shot for SFX) */
  public previewSfx() {
    this.init();
    this.playSample('gun556', 0.8, { echo: 0.36 });
  }

  /** Magazine change for this weapon, cut to the reload time so it never outlasts the animation */
  public playReload(category: WeaponCategory = 'AR', weaponId?: string, duration = 2.4) {
    const v = gunVoice(category, weaponId);
    // handling noise is quiet next to gunfire and heard from altitude: dull, little tail
    this.playSample(v.reload, 0.3, { rate: v.reloadRate ?? 1, maxDur: Math.max(0.8, duration), lowpass: 3600, echo: 0.08 });
  }
  private lastHit = 0;
  public playHit() {
    const t = performance.now();
    if (t - this.lastHit < 40) return; // 40 ms throttle like wwz_project
    this.lastHit = t;
    // bullet strikes / blood splats are heard from the drone's altitude too: duller, further away,
    // with a short tail off the open ground (same chain as the gunshots)
    this.playSample('hit', 0.2, { lowpass: 2200, echo: 0.16 });
  }
  public playWaveStart() {
    if (!this.playSample('waveStart', 0.8)) this.playAlarm();
  }
  public playGameOver() {
    this.playSample('gameOver', 0.78);
  }
  public playUi(sound: UiSound) {
    const s = UI_SOUND[sound];
    this.playSample(s.key, s.vol);
  }
  /** a one-of-a-kind gun came in (GunReveal.tsx): timed to its light sweep at 0.8 s and its name at 1.5 s */
  public playGunReveal() {
    this.playSample('gunReveal', 0.9);
  }
  public playUpgrade(merge = false) {
    this.playSample(merge ? 'merge' : 'upgrade', merge ? 0.9 : 0.6);
  }

  private buildNoiseBuffers() {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const shotLen = Math.floor(sr * 0.09);
    this.shotNoiseBuffer = this.ctx.createBuffer(1, shotLen, sr);
    const sData = this.shotNoiseBuffer.getChannelData(0);
    for (let i = 0; i < shotLen; i++) {
      sData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (shotLen * 0.30));
    }

    const boomLen = Math.floor(sr * 0.65);
    this.boomNoiseBuffer = this.ctx.createBuffer(1, boomLen, sr);
    const bData = this.boomNoiseBuffer.getChannelData(0);
    for (let i = 0; i < boomLen; i++) {
      bData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (boomLen * 0.28));
    }
  }

  public playGunshot(category: WeaponCategory, suppressed = false, heavy = false, weaponId?: string) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastShotTime < 0.028) return;
    this.lastShotTime = now;

    // Recorded reports only, voice-limited (16 like wwz_project) so dense full-auto never clips.
    // If the samples haven't decoded yet the shot is simply silent.
    if (this.activeShots >= 16) return;
    const v = heavy && !weaponId ? { ...gunVoice('SNIPER', 'M2') } : gunVoice(category, weaponId);
    // a suppressor takes the crack and most of the tail away, and lifts the pitch a touch
    const opts = suppressed
      ? { rate: v.rate * 1.08, lowpass: 1500, echo: 0.06 }
      : { rate: v.rate, echo: v.echo };
    if (this.playSample(v.key, suppressed ? v.vol * 0.42 : v.vol, opts)) {
      this.activeShots++;
      window.setTimeout(() => (this.activeShots = Math.max(0, this.activeShots - 1)), 350);
    }
  }

  /** tonal synth bleeps removed (read as odd 'chirps'); recorded SFX only. Kept so call sites stay valid. */
  public playCasingClink() {}

  public playExplosion(heavy = false) {
    // explosions sit ~3-4 dB over a rifle report (as in the original mix)
    if (this.playSample(heavy ? 'explosionLarge' : 'explosion', heavy ? 1.35 : 1.2, { echo: heavy ? 0.7 : 0.55 })) return;
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.boomNoiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const duration = heavy ? 0.62 : 0.40;
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.boomNoiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(heavy ? 540 : 820, now);
      filter.frequency.exponentialRampToValueAtTime(38, now + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(heavy ? 0.25 : 0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.feedIn ?? this.ctx.destination);
      noise.start(now);
    } catch {
      // Ignore
    }
  }

  private weather: { rain: GainNode; wind: GainNode; howl: GainNode } | null = null;
  private weatherLevel = { rain: -1, wind: -1 };

  /** rain and wind in the drone's microphone, both 0..1. Called every frame; nothing is built before the first drop */
  public setWeather(rain: number, wind: number) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.feedIn) return;
    if (!this.weather) {
      if (rain < 0.01 && wind < 0.01) return;
      this.buildWeather();
    }
    const was = this.weatherLevel;
    if (Math.abs(rain - was.rain) < 0.01 && Math.abs(wind - was.wind) < 0.01) return;
    this.weatherLevel = { rain, wind };
    const now = this.ctx.currentTime;
    const w = this.weather!;
    w.rain.gain.setTargetAtTime(rain * 0.05, now, 0.4);
    w.wind.gain.setTargetAtTime(wind * 0.13, now, 0.6);
    w.howl.gain.setTargetAtTime(wind * wind * 0.16, now, 0.6);
  }

  private buildWeather() {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const voice = (type: BiquadFilterType, freq: number, q: number, rate: number, gusts: [number, number][]) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = rate;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const swell = ctx.createGain();
      swell.gain.value = 0.7;
      const level = ctx.createGain();
      level.gain.value = 0;
      // gusts: slow waves that never line up, on the loudness and a little on the pitch
      for (const [hz, depth] of gusts) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = hz;
        const g = ctx.createGain();
        g.gain.value = depth;
        const bend = ctx.createGain();
        bend.gain.value = freq * depth * 0.5;
        lfo.connect(g).connect(swell.gain);
        lfo.connect(bend).connect(f.frequency);
        lfo.start();
      }
      src.connect(f).connect(swell).connect(level).connect(this.feedIn!);
      src.start();
      return level;
    };
    this.weather = {
      rain: voice('highpass', 1400, 0.4, 1, [[0.13, 0.12]]),
      wind: voice('lowpass', 480, 0.6, 0.8, [[0.09, 0.3], [0.23, 0.18]]),
      howl: voice('bandpass', 430, 7, 0.9, [[0.07, 0.35], [0.19, 0.25]]),
    };
  }

  /** a roll of thunder, `delay` seconds after the flash */
  public playThunder(delay = 0.8) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.sfxBus) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const len = 4.2;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
    const d = buf.getChannelData(0);
    // a crack, then the same rumble coming back from further and further away
    const claps = [[0, 1, 0.5], [0.35, 0.7, 0.9], [1.1, 0.55, 1.1], [2, 0.3, 1]].map(([at, k, tail]) => [at + Math.random() * 0.15, k, tail]);
    for (let i = 0; i < d.length; i++) {
      const t = i / ctx.sampleRate;
      let a = 0;
      for (const [at, k, tail] of claps) if (t > at) a += k * Math.min(1, (t - at) * 30) * Math.exp(-(t - at) / (tail * 0.45));
      d[i] = (Math.random() * 2 - 1) * a * Math.min(1, (len - t) * 2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t0);
    f.frequency.exponentialRampToValueAtTime(130, t0 + 1.6);
    const g = ctx.createGain();
    g.gain.value = 1.1;
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t0);
  }

  public playA10Brrrt() {
    // skip the file's first 0.5 s and fade in 0.1 s so the BRRRT lands immediately (as in wwz_project)
    if (this.playSample('a10', 1.2, { offset: 0.5, fadeIn: 0.1, echo: 0.5 })) return;
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(64, now);
      osc.frequency.linearRampToValueAtTime(52, now + 0.85);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(220, now);
      filter.Q.setValueAtTime(1.4, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.19, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.feedIn ?? this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.95);
    } catch {
      // Ignore
    }
  }

  /** tonal synth bleeps removed (read as odd 'chirps'); recorded SFX only. Kept so call sites stay valid. */
  public playNucShutter() {}

  /** tonal synth bleeps removed (read as odd 'chirps'); recorded SFX only. Kept so call sites stay valid. */
  public playClick(_pitch = 720) {}

  /** tonal synth bleeps removed (read as odd 'chirps'); recorded SFX only. Kept so call sites stay valid. */
  public playAlarm() {}
}

export const SoundEngine = new SoundEngineImpl();
