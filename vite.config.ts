import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

// Demo storage: without Supabase, books are served from content/books at ./books/<id>.txt.
// With Supabase configured they are downloaded from the storage bucket instead and
// are not copied into the build, which keeps the app itself small.
function demoBooks(enabled: boolean): Plugin {
  const dir = path.resolve('content/books');
  return {
    name: 'demo-books',
    configureServer(server) {
      server.middlewares.use('/books', (req, res, next) => {
        const file = path.join(dir, path.basename(decodeURIComponent((req.url || '').split('?')[0])));
        if (!file.endsWith('.txt') || !fs.existsSync(file)) return next();
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Content-Length', fs.statSync(file).size);
        fs.createReadStream(file).pipe(res);
      });
    },
    writeBundle(opts) {
      if (!enabled) return;
      const out = path.join(opts.dir || 'dist', 'books');
      fs.mkdirSync(out, { recursive: true });
      for (const f of fs.readdirSync(dir)) if (f.endsWith('.txt')) fs.copyFileSync(path.join(dir, f), path.join(out, f));
    },
  };
}

// Writes the list of built files into dist/sw.js so the first visit caches the whole app shell.
function swPrecache(): Plugin {
  let files: string[] = [];
  return {
    name: 'sw-precache',
    generateBundle(_o, bundle) { files = Object.keys(bundle).filter((f) => /\.(js|css)$/.test(f)).map((f) => './' + f); },
    writeBundle(opts) {
      const sw = path.join(opts.dir || 'dist', 'sw.js');
      if (!fs.existsSync(sw)) return;
      const head = `self.__ASSETS = ${JSON.stringify(files)};\nself.__BUILD = ${JSON.stringify(Date.now().toString(36))};\n`;
      fs.writeFileSync(sw, head + fs.readFileSync(sw, 'utf8'));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: './',
    plugins: [react(), demoBooks(!env.VITE_SUPABASE_URL), swPrecache()],
    build: { target: 'es2022', chunkSizeWarningLimit: 600 },
    test: { environment: 'node' },
  };
});
