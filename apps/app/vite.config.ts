import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

const crossFetchShim = path.resolve(__dirname, 'src/lib/shims/cross-fetch.ts');
const baseInjectedShim = path.resolve(
  __dirname,
  'src/lib/shims/baseAccountInjectedProvider.ts',
);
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

function localActivityApiPlugin(): Plugin {
  return {
    name: 'predock-local-activity-api',
    configureServer(server) {
      server.middlewares.use('/api/activity', async (req, res, next) => {
        try {
          const mod = await server.ssrLoadModule('/api/activity.ts');
          const handler = mod.default as (
            request: unknown,
            response: unknown,
          ) => Promise<void>;
          await handler(req, res);
        } catch (err) {
          next(err as Error);
        }
      });
    },
  };
}

const SERVER_ENV_KEYS = [
  'NEON_APP_URL',
  'NEON_DATABASE_URL',
  'DATABASE_URL',
  'POSTGRES_URL',
  'BASE_MAINNET_RPC_URL',
  'VITE_BASE_MAINNET_RPC_URL',
  'MARKET_ADDRESS',
  'VITE_MARKET_ADDRESS',
] as const;

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, path.resolve(__dirname, '../..'), '');
  const appEnv = loadEnv(mode, __dirname, '');
  for (const key of SERVER_ENV_KEYS) {
    if (!process.env[key]?.trim()) {
      const candidate = appEnv[key]?.trim() || rootEnv[key]?.trim();
      if (candidate) {
        process.env[key] = candidate;
      }
    }
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      brandAssetsPlugin(),
      localActivityApiPlugin(),
      {
        name: 'iframe-safe-wallet-shims',
        enforce: 'pre',
        resolveId(source, importer) {
          if (
            source === 'cross-fetch' ||
            source === 'cross-fetch/dist/browser-ponyfill.js'
          ) {
            return crossFetchShim;
          }
          if (
            (source.endsWith('getInjectedProvider.js') ||
              source.endsWith('getInjectedProvider')) &&
            importer?.includes('@base-org')
          ) {
            return baseInjectedShim;
          }
          return null;
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
        '@predock/brand': brandSrcDir,
        'cross-fetch': crossFetchShim,
        'cross-fetch/dist/browser-ponyfill.js': crossFetchShim,
      },
    },
    optimizeDeps: {
      esbuildOptions: {
        plugins: [
          {
            name: 'iframe-safe-wallet-esbuild-shims',
            setup(build) {
              build.onResolve(
                { filter: /^cross-fetch(\/dist\/browser-ponyfill\.js)?$/ },
                () => ({ path: crossFetchShim }),
              );
              build.onResolve(
                { filter: /getInjectedProvider(\.js)?$/ },
                (args) => {
                  if (args.importer.includes('@base-org')) {
                    return { path: baseInjectedShim };
                  }
                  return null;
                },
              );
            },
          },
        ],
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify: file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
