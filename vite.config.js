import { defineConfig } from 'vite';

// GitHub Pages project site: build output (docs/) is served from main/docs
// at https://ismailatilla.github.io/ashen-vigil/
export default defineConfig({
  base: '/ashen-vigil/',
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    target: 'es2020',
  },
});