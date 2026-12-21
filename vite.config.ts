import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { createApi } from './server/api.mjs';

function setup(server) {
  const api = createApi(resolve(process.env.PRINTER_DATA || '.printer-ai-dev'));
  server.middlewares.use((req, res, next) => {
    if (req.url?.startsWith('/api/')) return api(req, res);
    return next();
  });
}

export default defineConfig({
  base: './',
  plugins: [react(), {
    name: 'local-quotation-service',
    configureServer: setup,
    configurePreviewServer: setup,
  }],
  server: {
    port: 5173, host: '127.0.0.1',
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.printer-ai-data/**', '**/.printer-ai-dev/**'] },
  },
  preview: { host: '127.0.0.1' },
});
