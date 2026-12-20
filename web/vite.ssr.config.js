import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Bản render cho máy chủ: gói cả React vào ../ssr/render.mjs để máy chủ không phải cài thêm gì
export default defineConfig({
  plugins: [react()],
  publicDir: false,
  ssr: { noExternal: true },
  build: { ssr: 'src/entry-server.jsx', outDir: '../ssr', emptyOutDir: true, minify: true, rollupOptions: { output: { entryFileNames: 'render.mjs', format: 'es' } } },
});
