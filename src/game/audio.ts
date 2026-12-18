import type { WeaponCategory } from '../config/balance';
import { LITE_RENDER } from './device';

// Recorded SFX (from the wwz_game project, public/assets/sounds). Synth fallbacks are used until
// a sample has decoded, or if a file is missing.
const SFX_BASE = '/assets/sounds/';
// Same pools / mapping as Tawan's wwz_project (src/lib/game/audio.ts):
//   gun_ar      -> full-auto: AR / SMG / LMG
//   gun_default -> semi-auto infantry fire (shotgun / default)
//   gun_rifle   -> DMR-type rifles
//   gun_sniper  -> sniper / .50
//   gun_pistol  -> handguns
const SAMPLE_FILES = {
  ar: ['gun_ar1.mp3', 'gun_ar2.mp3', 'gun_ar3.mp3'],
  rifle: ['gun_default1.mp3', 'gun_default2.mp3', 'gun_default3.mp3', 'gun_rifle.mp3', 'gun_rifle2.mp3'],
  sniper: ['gun_sniper.mp3', 'gun_sniper2.mp3', 'gun_sniper3.mp3'],
  pistol: ['gun_pistol.wav'],
  shotgun: ['gun_default1.mp3', 'gun_default2.mp3', 'gun_default3.mp3'],
  reload: ['gun_reload.wav'],
  explosion: ['impact_explosion.mp3'],
  explosionLarge: ['impact_grenadelauncher.mp3', 'impact_launcher.mp3'],
  a10: ['skill_a10.mp3'],
  hit: ['hit1.mp3', 'hit2.wav', 'hit3.wav'],
  waveStart: ['ui_startwave.mp3'],
  gameOver: ['ui_gameover.mp3'],
  upgrade: ['ui_upgradedone.mp3'],
  merge: ['ui_mergecomplete.mp3'],
  ambient: ['ambient_bg.mp3'],
} as const;
type SampleKey = keyof typeof SAMPLE_FILES;
/** Interface stingers and menu music stay clean; everything else is heard through the camera feed */
const UI_KEYS = new Set<SampleKey>(['waveStart', 'gameOver', 'upgrade', 'merge']);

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
/** Start downloading soundtrack files in the background (the main theme first) */
export function prefetchMusic(keys: MusicKey[] = Object.keys(MUSIC_FILES) as MusicKey[]) {
  void keys.reduce<Promise<unknown>>((chain, k) => chain.then(() => musicUrl(k)), Promise.resolve());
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
  private samples = new Map<SampleKey, AudioBuffer[]>();
  private master: GainNode | null = null;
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
        this.master.gain.value = 1.0;
        this.master.connect(comp);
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
    feed.connect(hp).connect(mid).connect(lp).connect(clip).connect(out).connect(this.master!);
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
    hiss.connect(hissBp).connect(hissG).connect(this.master!);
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
        const bufs: AudioBuffer[] = [];
        for (const file of SAMPLE_FILES[key]) {
          try {
            const data = await (PREFETCH.get(file) ?? Promise.resolve(null));
            if (!data) continue;
            // decodeAudioData detaches the buffer; decode a copy so a retry stays possible
            bufs.push(await ctx.decodeAudioData(data.slice(0)));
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
      src.buffer = bufs[Math.floor(Math.random() * bufs.length)];
      src.playbackRate.value = (opts.rate ?? 1) * (0.95 + Math.random() * 0.1);
      const gain = this.ctx.createGain();
      gain.gain.value = vol * (0.88 + Math.random() * 0.2);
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
      gain.connect(world ? this.feedIn! : this.master);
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
      if (opts.maxDur) {
        gain.gain.setValueAtTime(gain.gain.value, now + opts.maxDur * 0.7);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + opts.maxDur);
        src.stop(now + opts.maxDur + 0.02);
      }
      const buf = src.buffer!;
      src.start(now, Math.min(opts.offset ?? 0, Math.max(0, buf.duration - 0.05)));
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
    const buf = key ? this.samples.get(key)?.[0] : undefined;
    if (!key || !buf || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(vol, now, 0.6);
    src.connect(gain);
    gain.connect(UI_KEYS.has(key) || !this.feedIn ? this.master : this.feedIn);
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
        gain.connect(this.master);
        return { el, gain };
      });
      this.music.set(key, p);
    }
    return p;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  public playReload() {
    this.playSample('reload', 0.28, { maxDur: 1.2, lowpass: 3000, echo: 0.1 });
  }
  private lastHit = 0;
  public playHit() {
    const t = performance.now();
    if (t - this.lastHit < 40) return; // 40 ms throttle like wwz_project
    this.lastHit = t;
    // bullet strikes / blood splats are heard from the drone's altitude too: duller, further away,
    // with a short tail off the open ground (same chain as the gunshots)
    this.playSample('hit', 0.3, { lowpass: 2200, echo: 0.16 });
  }
  public playWaveStart() {
    if (!this.playSample('waveStart', 0.5)) this.playAlarm();
  }
  public playGameOver() {
    this.playSample('gameOver', 0.55);
  }
  public playUpgrade(merge = false) {
    this.playSample(merge ? 'merge' : 'upgrade', 0.45);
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

  public playGunshot(category: WeaponCategory, suppressed = false, heavy = false) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastShotTime < 0.028) return;
    this.lastShotTime = now;

    // Recorded reports only (voice-limited so full-auto doesn't clip). The old synthesized
    // "zip" gunshot is gone: if the samples haven't decoded yet the shot is simply silent.
    if (!this.samples.has('ar')) return;
    // polyphony 16 like wwz_project; full natural tail (no truncation)
    if (this.activeShots < 16) {
      const key: SampleKey =
        category === 'SNIPER' || heavy
          ? 'sniper'
          : category === 'AR' || category === 'SMG' || category === 'LMG'
          ? 'ar'
          : category === 'HANDGUN'
          ? 'pistol'
          : 'shotgun';
      const vol = suppressed ? 0.38 : 0.95;
      // open-ground echo: big rifles roll off the treeline longer; a suppressor leaves almost no tail
      const echo = suppressed ? 0.06 : key === 'sniper' ? 0.62 : key === 'pistol' ? 0.3 : 0.42;
      if (this.playSample(key, vol, { lowpass: suppressed ? 1500 : undefined, rate: suppressed ? 1.06 : 1, echo })) {
        this.activeShots++;
        window.setTimeout(() => (this.activeShots = Math.max(0, this.activeShots - 1)), 350);
        return;
      }
    }

  }

  public playCasingClink() {
    return; // tonal synth bleeps removed (read as odd 'chirps'); recorded SFX only
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(3900 + Math.random() * 850, now);
      gain.gain.setValueAtTime(0.011, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
      osc.connect(gain);
      gain.connect(this.feedIn ?? this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.032);
    } catch {
      // Ignore
    }
  }

  public playExplosion(heavy = false) {
    if (this.playSample(heavy ? 'explosionLarge' : 'explosion', 1.0, { echo: heavy ? 0.7 : 0.55 })) return;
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

  public playA10Brrrt() {
    // skip the file's first 0.5 s and fade in 0.1 s so the BRRRT lands immediately (as in wwz_project)
    if (this.playSample('a10', 1.0, { offset: 0.5, fadeIn: 0.1, echo: 0.5 })) return;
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

  public playNucShutter() {
    return; // tonal synth bleeps removed (read as odd 'chirps'); recorded SFX only
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.022);
      osc.connect(gain);
      gain.connect(this.feedIn ?? this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.025);
    } catch {
      // Ignore
    }
  }

  public playClick(pitch = 720) {
    return; // tonal synth bleeps removed (read as odd 'chirps'); recorded SFX only
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, now + 0.038);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(this.feedIn ?? this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.044);
    } catch {
      // Ignore
    }
  }

  public playAlarm() {
    return; // tonal synth bleeps removed (read as odd 'chirps'); recorded SFX only
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.linearRampToValueAtTime(590, now + 0.18);
      osc.frequency.linearRampToValueAtTime(420, now + 0.40);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.43);
      osc.connect(gain);
      gain.connect(this.feedIn ?? this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.44);
    } catch {
      // Ignore
    }
  }
}

export const SoundEngine = new SoundEngineImpl();
