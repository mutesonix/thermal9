import { useEffect, useState } from 'react';
import type { Window as TauriWindow } from '@tauri-apps/api/window';
import { isTauriDesktop } from './updater';

/**
 * Fullscreen / windowed handling for both builds.
 *  - PC app (Tauri): borderless fullscreen + window size presets. The choice is saved on this device and applied at boot.
 *  - Browser: Fullscreen API. Browsers only allow it from a click or key press, so it is never restored at boot.
 * F11 and Alt+Enter toggle fullscreen everywhere.
 */
export interface WindowSize {
  width: number;
  height: number;
}

export interface DisplayState {
  /** false where the browser has no Fullscreen API (iPhone Safari) */
  supported: boolean;
  desktop: boolean;
  fullscreen: boolean;
  maximized: boolean;
  /** current window size in physical pixels (PC app only) */
  size: WindowSize | null;
  /** size presets that fit on the current monitor (PC app only) */
  presets: WindowSize[];
}

interface DisplayPrefs {
  fullscreen: boolean;
  maximized: boolean;
  size: WindowSize | null;
}

const STORE_KEY = 'thermal9.display.v1';
const PRESETS: WindowSize[] = [
  { width: 1280, height: 720 },
  { width: 1600, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3200, height: 1800 },
];
/** same as minWidth / minHeight in src-tauri/tauri.conf.json (logical pixels) */
const MIN_LOGICAL: WindowSize = { width: 1024, height: 640 };

const desktop = isTauriDesktop();
let state: DisplayState = {
  supported: desktop || (typeof document !== 'undefined' && !!document.fullscreenEnabled),
  desktop,
  fullscreen: false,
  maximized: false,
  size: null,
  presets: [],
};
const listeners = new Set<(s: DisplayState) => void>();

function setState(patch: Partial<DisplayState>) {
  state = { ...state, ...patch };
  for (const fn of listeners) fn(state);
}

// ---------------------------------------------------------------- saved choice (PC app)
function loadPrefs(): DisplayPrefs {
  const prefs: DisplayPrefs = { fullscreen: false, maximized: false, size: null };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') as Partial<DisplayPrefs>;
    prefs.fullscreen = raw.fullscreen === true;
    prefs.maximized = raw.maximized === true;
    if (raw.size && raw.size.width > 0 && raw.size.height > 0) prefs.size = { width: raw.size.width, height: raw.size.height };
  } catch {
    /* unreadable: defaults */
  }
  return prefs;
}
let prefs = loadPrefs();
function savePrefs(patch: Partial<DisplayPrefs>) {
  prefs = { ...prefs, ...patch };
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
  } catch {
    /* storage blocked: the choice lasts for this run */
  }
}

// ---------------------------------------------------------------- PC app
let winPromise: Promise<TauriWindow> | null = null;
const appWindow = () => (winPromise ??= import('@tauri-apps/api/window').then((m) => m.getCurrentWindow()));

/** Window changes run one after another; resize events that they cause are not saved as the player's own choice. */
let queue: Promise<void> = Promise.resolve();
let applying = 0;
function enqueue(job: () => Promise<void>): Promise<void> {
  applying++;
  queue = queue
    .then(job)
    .catch((err) => console.warn('[display]', err))
    .then(async () => {
      applying--;
      await readWindow().catch(() => {});
    });
  return queue;
}

/** Largest and smallest inner size that fits the monitor the window is on. */
async function sizeLimits(win: TauriWindow): Promise<{ min: WindowSize; max: WindowSize } | null> {
  const { currentMonitor } = await import('@tauri-apps/api/window');
  const mon = await currentMonitor();
  if (!mon) return null;
  const [inner, outer, full] = await Promise.all([win.innerSize(), win.outerSize(), win.isFullscreen()]);
  // a fullscreen window has no title bar to measure: allow for a standard one
  const frameW = full ? 16 * mon.scaleFactor : Math.max(0, outer.width - inner.width);
  const frameH = full ? 40 * mon.scaleFactor : Math.max(0, outer.height - inner.height);
  return {
    min: { width: MIN_LOGICAL.width * mon.scaleFactor, height: MIN_LOGICAL.height * mon.scaleFactor },
    max: { width: Math.floor(mon.workArea.size.width - frameW), height: Math.floor(mon.workArea.size.height - frameH) },
  };
}

/** Read the real window state (it also changes from the title bar, Win+arrow keys or dragging an edge). */
async function readWindow() {
  const win = await appWindow();
  const [fullscreen, maximized, minimized, inner, limits] = await Promise.all([
    win.isFullscreen(),
    win.isMaximized(),
    win.isMinimized(),
    win.innerSize(),
    sizeLimits(win),
  ]);
  if (minimized || applying) return;
  const size = { width: inner.width, height: inner.height };
  const presets = limits
    ? PRESETS.filter((p) => p.width >= limits.min.width && p.height >= limits.min.height && p.width <= limits.max.width && p.height <= limits.max.height)
    : [];
  setState({ fullscreen, maximized, size, presets });
  if (!fullscreen) savePrefs(maximized ? { maximized } : { maximized, size });
}

async function applyWindowed(win: TauriWindow) {
  if (prefs.maximized) {
    await win.maximize();
    return;
  }
  if (await win.isMaximized()) await win.unmaximize();
  if (!prefs.size) return;
  const { PhysicalSize } = await import('@tauri-apps/api/dpi');
  const limits = await sizeLimits(win);
  // the saved size may come from a bigger monitor
  const width = limits ? Math.min(prefs.size.width, limits.max.width) : prefs.size.width;
  const height = limits ? Math.min(prefs.size.height, limits.max.height) : prefs.size.height;
  const now = await win.innerSize();
  if (now.width === width && now.height === height) return;
  await win.setSize(new PhysicalSize(width, height));
  await win.center();
}

// ---------------------------------------------------------------- browser
/** Chrome / Edge: keep Esc for the game (pause menu); holding Esc still leaves fullscreen. Other browsers ignore this. */
function lockEscape() {
  const kb = (navigator as Navigator & { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard;
  void kb?.lock?.(['Escape']).catch(() => {});
}

// ---------------------------------------------------------------- public API
export async function setFullscreen(on: boolean): Promise<void> {
  if (!state.supported) return;
  if (desktop) {
    savePrefs({ fullscreen: on });
    setState({ fullscreen: on }); // at once, so a second F11 toggles back even while the window is still changing
    return enqueue(async () => {
      const win = await appWindow();
      await win.setFullscreen(on);
      if (!on) await applyWindowed(win);
    });
  }
  try {
    if (on && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      lockEscape();
    } else if (!on && document.fullscreenElement) await document.exitFullscreen();
  } catch (err) {
    console.warn('[display]', err);
  }
}

/** PC app: pick a window size, or 'max' to fill the desktop with the title bar still showing. */
export function setWindowSize(size: WindowSize | 'max'): Promise<void> {
  if (!desktop) return Promise.resolve();
  savePrefs(size === 'max' ? { maximized: true } : { maximized: false, size });
  return enqueue(async () => applyWindowed(await appWindow()));
}

/** Call once at startup: restores the saved mode (PC app) and turns on the F11 / Alt+Enter shortcuts. */
export function initDisplay() {
  if (!state.supported) return;

  // capture phase on window, registered before any screen: works in menus, cutscenes and battle alike
  window.addEventListener(
    'keydown',
    (e) => {
      const altEnter = e.key === 'Enter' && e.altKey && !e.ctrlKey;
      if (e.key !== 'F11' && !altEnter) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) void setFullscreen(!state.fullscreen);
    },
    true,
  );

  if (!desktop) {
    const sync = () => setState({ fullscreen: !!document.fullscreenElement });
    document.addEventListener('fullscreenchange', sync);
    sync();
    return;
  }

  void enqueue(async () => {
    const win = await appWindow();
    let timer = 0;
    await win.onResized(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void readWindow().catch(() => {}), 250);
    });
    if (prefs.fullscreen) await win.setFullscreen(true);
    else await applyWindowed(win);
  });
}

export function useDisplay(): DisplayState {
  const [snap, setSnap] = useState(state);
  useEffect(() => {
    listeners.add(setSnap);
    setSnap(state);
    return () => void listeners.delete(setSnap);
  }, []);
  return snap;
}
