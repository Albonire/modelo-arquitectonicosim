import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Build de un solo archivo HTML: se abre con doble clic, sin internet.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 4000,
  },
});
