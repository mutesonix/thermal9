import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Offline / installable build: writes dist/sw.js listing every file in dist (see scripts/sw-template.js)
      {
        name: 'pwa-precache',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) return;
          // design docs / AI Studio handoff live in public/ for reference only: never publish them
          fs.rmSync(path.join(distDir, 'assets/aistudio'), { recursive: true, force: true });
          const files: string[] = [];
          const walk = (dir: string) => {
            for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
              const p = path.join(dir, e.name);
              if (e.isDirectory()) walk(p);
              else files.push('/' + path.relative(distDir, p).split(path.sep).join('/'));
            }
          };
          walk(distDir);
          const precache = files.filter((f) => f !== '/sw.js' && f !== '/_headers' && !f.endsWith('.md') && !f.startsWith('/assets/aistudio/'));
          // index.html must be under its route too
          precache.unshift('/');
          const version = Date.now().toString(36);
          const tpl = fs.readFileSync(path.resolve(__dirname, 'scripts/sw-template.js'), 'utf8');
          fs.writeFileSync(path.join(distDir, 'sw.js'), tpl.replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(precache, null, 0)));
          const bytes = files.reduce((s, f) => s + fs.statSync(path.join(distDir, f)).size, 0);
          console.log(`[pwa] sw.js precaches ${precache.length} files, dist total ${(bytes / 1048576).toFixed(1)} MB`);
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // Reachable from other devices (LAN / Tailscale): listen on every interface and accept the
      // Tailscale IP and MagicDNS name (e.g. http://takumi-1:3010) as Host headers.
      host: '0.0.0.0',
      port: 3010,
      strictPort: true,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
