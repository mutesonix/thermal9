/**
 * Offline support for the hosted build (Cloudflare Pages). Only registered in production builds:
 * the dev server (localhost / Tailscale) must never be cached, or edits would not show up.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const go = () => navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('[pwa] service worker failed', err));
  // the 3D scene can hold the load event back for a long time: don't wait for it
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}
