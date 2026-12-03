import { defineConfig } from 'vite';

export default defineConfig({
  base: '/kamla/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
  },
});
