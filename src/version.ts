declare const __APP_BUILD__: { version: string; build: string; sha: string } | undefined;

/** Injected by vite.config.ts at build time (version from scripts/app-version.ts, UTC build stamp, commit) */
export const APP_BUILD = typeof __APP_BUILD__ !== 'undefined' ? __APP_BUILD__ : { version: 'dev', build: '', sha: 'local' };
export const VERSION_LABEL = `v${APP_BUILD.version}${APP_BUILD.build ? ` · build ${APP_BUILD.build}` : ''} · ${APP_BUILD.sha}`;
