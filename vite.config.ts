import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {createHash} from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

/**
 * Writes dist/sw.js after each production build: the service worker template
 * (src/sw.template.js) with the list of built files filled in, so the game can
 * be opened with no internet once it has been loaded one time.
 */
function offlineServiceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'offline-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (!fs.existsSync(outDir)) return;
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else files.push('/' + path.relative(outDir, full).split(path.sep).join('/'));
        }
      };
      walk(outDir);
      const assets = files.filter((f) => f !== '/sw.js' && f !== '/index.html').sort();
      assets.unshift('/');
      const hash = createHash('sha256');
      for (const f of ['/index.html', ...assets.slice(1)]) {
        hash.update(f);
        hash.update(fs.readFileSync(path.join(outDir, f)));
      }
      const template = fs.readFileSync(path.resolve(import.meta.dirname, 'src/sw.template.js'), 'utf8');
      fs.writeFileSync(
        path.join(outDir, 'sw.js'),
        template
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace("'__ASSETS__'", JSON.stringify(assets)),
      );
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), offlineServiceWorker()],
    build: {
      // three.js alone is about 700 kB minified; the optional Firebase code is split out.
      chunkSizeWarningLimit: 1100,
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
  };
});
