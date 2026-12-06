import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// En développement, Vite (port 5173) relaie /api vers le serveur local (port 5178).
// En production, le front compilé est servi directement par le serveur.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:5178', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    // Aucun fichier intégré en « data: » : la CSP stricte (font-src 'self') les bloquerait.
    assetsInlineLimit: 0,
    // Socle commun (React, motion, routeur, Radix, zod) ≈ 840 kB servi en local ; les écrans
    // secondaires sont des fichiers séparés chargés à la demande (voir app/router.tsx).
    chunkSizeWarningLimit: 900,
  },
});
