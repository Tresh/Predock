import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

const brandAssetsDir = path.resolve(__dirname, '../../packages/brand/assets');
const brandSrcDir = path.resolve(__dirname, '../../packages/brand/src');

const CONTENT_TYPES: Record<string, string> = {
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function brandAssetsPlugin(): Plugin {
  const sendAsset = (
    reqUrl: string | undefined,
    res: { setHeader: (k: string, v: string) => void; end: (buf: Buffer) => void },
    next: () => void,
  ) => {
    const urlPath = (reqUrl ?? '').split('?')[0];
    if (!urlPath || urlPath === '/') {
      next();
      return;
    }
    const baseName = path.posix.basename(urlPath);
    if (`/${baseName}` !== urlPath) {
      next();
      return;
    }
    const candidate = path.join(brandAssetsDir, baseName);
    if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
      next();
      return;
    }
    const ext = path.extname(baseName).toLowerCase();
    res.setHeader('Content-Type', CONTENT_TYPES[ext] ?? 'application/octet-stream');
    res.end(fs.readFileSync(candidate));
  };

  return {
    name: 'predock-brand-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => sendAsset(req.url, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => sendAsset(req.url, res, next));
    },
    closeBundle(error?: Error) {
      if (error || !fs.existsSync(brandAssetsDir)) return;
      const distDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(distDir)) return;
      for (const entry of fs.readdirSync(brandAssetsDir)) {
        fs.cpSync(path.join(brandAssetsDir, entry), path.join(distDir, entry), {
          force: true,
        });
      }
    },
  };
}

export default defineConfig(() => ({
  plugins: [react(), tailwindcss(), brandAssetsPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@predock/brand': brandSrcDir,
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3001,
    allowedHosts: true as const,
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
}));
