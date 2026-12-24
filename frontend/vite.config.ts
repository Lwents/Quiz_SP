import { defineConfig, loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, path.resolve(import.meta.dirname, '..'), ['BACKEND_', 'TTDPT_BACKEND', 'KHO_']);
  const toolPort = (process.env.TTDPT_BACKEND || env.TTDPT_BACKEND) === 'backend' ? 8000 : 8001;
  const upstream = new URL(process.env.BACKEND_UPSTREAM || env.BACKEND_UPSTREAM || 'http://localhost:8001');
  const khoUpstream = process.env.KHO_UPSTREAM || env.KHO_UPSTREAM || '';
  const prefix = upstream.pathname.replace(/\/$/, '');
  const backendProxy: ProxyOptions = {
    target: upstream.origin,
    changeOrigin: true,
    secure: true,
    configure: (proxy) => {
      proxy.on('proxyRes', (response) => {
        const location = response.headers.location;
        const base = `${upstream.origin}${prefix}`;
        if (location?.startsWith(`${base}/`)) {
          response.headers.location = location.slice(base.length);
        }
      });
    },
    rewrite: (requestPath: string) => `${prefix}${requestPath}`,
  };
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      host: true,
      proxy: {
        '/api/v1/tools/ttdpt/': { target: `http://127.0.0.1:${toolPort}`, changeOrigin: true },
        '/api': backendProxy,
        '/media': backendProxy,
        ...(khoUpstream ? { '/kho': { target: khoUpstream, changeOrigin: true, secure: true } } : {}),
      },
    },
  };
});
