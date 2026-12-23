import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// La version construite est un unique fichier HTML autonome (dist/index.html), jouable par double-clic.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  // iife : les workers « module » en ligne sont refusés quand la page est ouverte en file://
  worker: { format: 'iife' },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  server: { port: 5190 },
});
