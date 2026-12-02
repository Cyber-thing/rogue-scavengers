import path from 'path';
import {fileURLToPath} from 'url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Сборка для GitHub Pages: `npm run build:pages`.
 * В отличие от vite.config.ts (AI Studio, всё в одном 17-МБ index.html через vite-plugin-singlefile)
 * здесь обычная сборка: отдельные кэшируемые файлы, картинки грузятся по мере надобности,
 * JS/CSS сжимаются gzip на стороне Pages.
 */
export default defineConfig({
  // Pages отдаёт сайт из подпапки /rogue-scavengers/ — пути к ассетам относительные
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {alias: {'@': path.resolve(__dirname, 'src')}},
  build: {
    target: 'es2020',
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: (id: string) => (/node_modules\/(react|react-dom|scheduler)\//.test(id) ? 'react' : undefined),
      },
    },
  },
});
