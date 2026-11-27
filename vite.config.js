import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    emptyOutDir: true
  },
  worker: {
    format: 'es'
  },
  server: {
    proxy: {
      '/api': { target: 'http://127.0.0.1:3000', changeOrigin: true }
    }
  },
  optimizeDeps: {
    exclude: ['@sqlite.org/sqlite-wasm']
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.js', 'tests/worker/migrations/**/*.test.js', 'tests/worker/repositories/**/*.test.js']
  }
});
