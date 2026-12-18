import { APP_BUILD } from './version';
import { isTauriDesktop } from './updater';

/**
 * Offline support for the hosted build (Cloudflare). Only registered in production builds:
 * the dev server (localhost / Tailscale) must never be cached, or edits would not show up.
 *
 * Update path: a home-screen app on iPad/iPhone can stay open for days, so the game polls
 * /version.json (never cached) and, when a newer deploy is live, asks the service worker to update
 * and shows a tap-to-reload bar.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || isTauriDesktop()) return;
  let reg: ServiceWorkerRegistration | undefined;
  const go = () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((r) => (reg = r))
        .catch((err) => console.warn('[pwa] service worker failed', err));
    }
  };
  // the 3D scene can hold the load event back for a long time: don't wait for it
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });

  let shown = false;
  const check = async () => {
    if (shown || !navigator.onLine) return;
    try {
      const res = await fetch('/version.json', { cache: 'no-store' });
      if (!res.ok) return;
      const live = (await res.json()) as { version: string; build: string; sha: string };
      if (live.build === APP_BUILD.build && live.sha === APP_BUILD.sha) return;
      shown = true;
      await reg?.update().catch(() => {});
      showUpdateBar(live.version);
    } catch {
      /* offline or not deployed with version.json yet */
    }
  };
  setTimeout(check, 8000);
  setInterval(check, 3 * 60_000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
}

function showUpdateBar(version: string) {
  const bar = document.createElement('button');
  bar.type = 'button';
  bar.textContent = `มีเวอร์ชันใหม่ v${version} · แตะเพื่ออัปเดต`;
  bar.setAttribute(
    'style',
    [
      'position:fixed',
      'left:50%',
      'top:calc(env(safe-area-inset-top, 0px) + 10px)',
      'transform:translateX(-50%)',
      'z-index:9999',
      'padding:10px 18px',
      'background:#f2f2f2',
      'color:#050505',
      'border:0',
      'font:600 13px/1 var(--font-ui, system-ui)',
      'letter-spacing:0.06em',
      'cursor:pointer',
      'box-shadow:0 4px 24px rgba(0,0,0,0.6)',
    ].join(';')
  );
  bar.onclick = async () => {
    bar.textContent = 'กำลังอัปเดต…';
    try {
      // drop every cached copy so the next load is guaranteed to be the new deploy
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('thermal9-') && !k.endsWith('-fonts')).map((k) => caches.delete(k)));
    } catch {
      /* ignore */
    }
    location.reload();
  };
  document.body.appendChild(bar);
}
