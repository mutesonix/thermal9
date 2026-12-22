import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type UserConfig} from 'vite';
import { execSync } from 'child_process';

/** Shown in the menu footer so every deploy is identifiable: package version + build stamp + commit */
function buildVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as { version: string };
  let sha = (process.env.WORKERS_CI_COMMIT_SHA || '').slice(0, 7);
  if (!sha) {
    try {
      sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      sha = 'local';
    }
  }
  const d = new Date();
  const p2 = (n: number) => String(n).padStart(2, '0');
  const stamp = `${String(d.getUTCFullYear()).slice(2)}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}.${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}`;
  return { version: pkg.version, build: stamp, sha };
}

export default defineConfig((): UserConfig => {
  const BUILD = buildVersion();
  return {
    define: {
      __APP_BUILD__: JSON.stringify(BUILD),
    },
    plugins: [
      react(),
      tailwindcss(),
      // The loading screen downloads every file the game uses. This lists them from public/ at build time
      // (src/preload.ts imports it), so new models / pictures / sounds are preloaded without touching code.
      {
        name: 'asset-manifest',
        resolveId: (id: string) => (id === 'virtual:asset-manifest' ? '\0asset-manifest' : undefined),
        load(id: string) {
          if (id !== '\0asset-manifest') return;
          const root = path.resolve(__dirname, 'public');
          const list: [string, number][] = [];
          const walk = (dir: string) => {
            for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
              const p = path.join(dir, e.name);
              const url = '/' + path.relative(root, p).split(path.sep).join('/');
              if (url === '/assets/aistudio') continue; // design reference, not shipped
              if (e.isDirectory()) walk(p);
              else if (/\.(glb|fbx|png|jpe?g|webp|svg|mp3|wav|ogg|mp4)$/i.test(e.name)) list.push([url, fs.statSync(p).size]);
            }
          };
          for (const dir of ['models', 'assets', 'brand', 'intro']) if (fs.existsSync(path.join(root, dir))) walk(path.join(root, dir));
          return `export default ${JSON.stringify(list)}`;
        },
      },
      // FX Editor (fx-editor.html): on the dev server, "Save to game file" writes public/fx/presets.json,
      // the shared preset file the game loads. Dev only: the hosted build has no write endpoint.
      {
        name: 'fx-presets-save',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use('/__fx/save', (req, res) => {
            if (req.method === 'GET') {
              res.setHeader('Content-Type', 'application/json');
              res.end('{"ok":true}');
              return;
            }
            if (req.method !== 'POST') {
              res.statusCode = 405;
              res.end();
              return;
            }
            let body = '';
            req.on('data', (c: Buffer) => {
              body += c.toString('utf8');
              if (body.length > 1_000_000) req.destroy();
            });
            req.on('end', () => {
              try {
                const data = JSON.parse(body) as { version?: number };
                if (data.version !== 1) throw new Error('bad presets');
                const file = path.resolve(__dirname, 'public/fx/presets.json');
                fs.mkdirSync(path.dirname(file), { recursive: true });
                fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
                res.setHeader('Content-Type', 'application/json');
                res.end('{"ok":true}');
              } catch (e) {
                res.statusCode = 400;
                res.end(JSON.stringify({ ok: false, error: String(e) }));
              }
            });
          });
        },
      },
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
          // live build id: the running game polls this to offer a reload when a new deploy is out
          fs.writeFileSync(path.join(distDir, 'version.json'), JSON.stringify(BUILD));
          walk(distDir);
          const precache = files.filter((f) => f !== '/sw.js' && f !== '/version.json' && f !== '/_headers' && !f.endsWith('.md') && !f.startsWith('/assets/aistudio/') && !/^\/intro\/shot\d\.mp4$/.test(f));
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
    build: {
      rollupOptions: {
        // second page: the standalone FX Editor (explosion / fire / smoke tuning)
        input: {
          main: path.resolve(__dirname, 'index.html'),
          fxeditor: path.resolve(__dirname, 'fx-editor.html'),
        },
      },
    },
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
      // Do not modifyâ€”file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
