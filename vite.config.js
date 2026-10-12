import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: Number(process.env.PORT) || 5173 },
  build: {
    // One JS chunk and one CSS file, so `npm run build:artifact` can inline
    // the whole app into a single self-contained page.
    cssCodeSplit: false,
    assetsInlineLimit: 1024 * 1024,
    rollupOptions: { output: { inlineDynamicImports: true, manualChunks: undefined } },
  },
});
