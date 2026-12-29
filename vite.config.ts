import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createPortfolioApi } from './server/portfolio-api.mjs';
const apiPlugin = (): Plugin => ({ name: 'portfolio-api', configureServer(server) { server.middlewares.use(createPortfolioApi()); }, configurePreviewServer(server) { server.middlewares.use(createPortfolioApi()); } });
export default defineConfig({
  plugins: [react(), apiPlugin()],
  resolve: { alias: { 'react-native': 'react-native-web' }, extensions: ['.web.tsx','.web.ts','.web.jsx','.web.js','.tsx','.ts','.jsx','.js'] },
  define: { __DEV__: JSON.stringify(process.env.NODE_ENV !== 'production'), global: 'globalThis' },
  // The 3D hero draws in a worker, which loads its masks on demand.
  worker: { format: 'es' },
  // Only what every page needs goes into the shared file. Everything else travels with the page that uses it.
  build: { assetsInlineLimit: 0, rollupOptions: { output: { manualChunks(id) { if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor'; } } } },
  server: { port: 3000, host: '127.0.0.1', watch: { ignored: ['**/public/media/**', '**/server/*.json'] } }
});
