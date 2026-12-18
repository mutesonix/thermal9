import { useEffect, useState } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';
import { APP_BUILD } from './version';

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'error';

export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion?: string;
  notes?: string;
  progressPct?: number;
  error?: string;
}

/** True when running inside the Tauri v2 Windows/Desktop shell rather than a web browser. */
export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

let state: UpdateState = {
  status: 'idle',
  currentVersion: APP_BUILD.version,
};
let pendingUpdate: Update | null = null;
let autoChecked = false;
const listeners = new Set<(s: UpdateState) => void>();

function setState(patch: Partial<UpdateState>) {
  state = { ...state, ...patch };
  for (const fn of listeners) fn(state);
}

export function getUpdateState(): UpdateState {
  return state;
}

export function subscribeUpdater(fn: (s: UpdateState) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Check GitHub Releases (Tauri) or /version.json (Web/PWA) for a newer build. */
export async function checkForAppUpdate(): Promise<UpdateState> {
  if (state.status === 'checking' || state.status === 'downloading' || state.status === 'installing') {
    return state;
  }

  setState({ status: 'checking', error: undefined, progressPct: undefined });

  if (isTauriDesktop()) {
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const found = await check({ timeout: 15_000 });
      if (pendingUpdate && pendingUpdate !== found) {
        await pendingUpdate.close().catch(() => {});
      }
      pendingUpdate = found;
      if (!found) {
        setState({ status: 'up-to-date', latestVersion: undefined, notes: undefined });
      } else {
        setState({
          status: 'available',
          currentVersion: found.currentVersion || APP_BUILD.version,
          latestVersion: found.version,
          notes: found.body,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setState({ status: 'error', error: msg || 'ไม่สามารถเช็กอัปเดตได้' });
    }
    return state;
  }

  // Web / PWA production fallback
  if (!import.meta.env.PROD) {
    setState({ status: 'up-to-date' });
    return state;
  }

  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    if (!res.ok) {
      setState({ status: 'up-to-date' });
      return state;
    }
    const live = (await res.json()) as { version: string; build: string; sha: string };
    if (live.build === APP_BUILD.build && live.sha === APP_BUILD.sha) {
      setState({ status: 'up-to-date' });
    } else {
      setState({ status: 'available', latestVersion: live.version });
    }
  } catch {
    setState({ status: 'error', error: 'Offline or unable to reach update server' });
  }
  return state;
}

/** Download and apply the pending update, then relaunch (Tauri) or reload (Web). */
export async function installAppUpdate(): Promise<void> {
  if (state.status === 'downloading' || state.status === 'installing') return;

  if (isTauriDesktop()) {
    if (!pendingUpdate) {
      const next = await checkForAppUpdate();
      if (next.status !== 'available' || !pendingUpdate) return;
    }
    const update = pendingUpdate;
    let totalBytes = 0;
    let downloadedBytes = 0;

    try {
      setState({ status: 'downloading', progressPct: 0, error: undefined });
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          totalBytes = event.data.contentLength ?? 0;
          downloadedBytes = 0;
          setState({ status: 'downloading', progressPct: 0 });
        } else if (event.event === 'Progress') {
          downloadedBytes += event.data.chunkLength;
          const pct = totalBytes > 0 ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)) : undefined;
          setState({ status: 'downloading', progressPct: pct });
        } else if (event.event === 'Finished') {
          setState({ status: 'installing', progressPct: 100 });
        }
      });

      setState({ status: 'installing', progressPct: 100 });
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setState({ status: 'error', error: msg || 'ติดตั้งอัปเดตไม่สำเร็จ' });
    }
    return;
  }

  // Web / PWA cache clear + reload
  setState({ status: 'installing', progressPct: 100 });
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('thermal9-') && !k.endsWith('-fonts')).map((k) => caches.delete(k)));
  } catch {
    /* ignore */
  }
  location.reload();
}

/** React hook subscribing to updater state; checks once 6 s after boot inside Tauri Desktop. */
export function useAppUpdater(): UpdateState {
  const [snap, setSnap] = useState<UpdateState>(getUpdateState);

  useEffect(() => {
    const unsub = subscribeUpdater(setSnap);
    if (!autoChecked && isTauriDesktop()) {
      autoChecked = true;
      const t = window.setTimeout(() => {
        void checkForAppUpdate();
      }, 6000);
      return () => {
        unsub();
        window.clearTimeout(t);
      };
    }
    return unsub;
  }, []);

  return snap;
}
