// The Great Escape talk, served at /escape/ as its own small build: the portfolio build is untouched.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'escape',
  base: './',
  plugins: [react()],
  build: { outDir: '../dist-escape/escape', emptyOutDir: true, assetsInlineLimit: 0 },
  server: { port: 3100, host: '127.0.0.1' },
  preview: { port: 3100, host: '127.0.0.1' }
});

