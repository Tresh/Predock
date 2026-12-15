import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAdminApp } from './src/server/app.js';
import { PgAdminStore } from './src/server/store.js';

async function startServer() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const port = Number(process.env.PORT ?? 3002);

  if (!process.env.NEON_DATABASE_URL) {
    console.error('[PREDOCK Admin] NEON_DATABASE_URL must be set to start admin server.');
    process.exit(1);
  }

  const store = new PgAdminStore(process.env.NEON_DATABASE_URL);
  await store.ensureInitialized();

  const app = createAdminApp({ store });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: __dirname,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.use('*', async (req, res, next) => {
      try {
        const html = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[PREDOCK Admin] Listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
