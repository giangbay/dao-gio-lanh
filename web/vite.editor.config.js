import { defineConfig } from 'vite';

// Trình soạn thảo bài viết cho trang /quan-tri (TipTap): build ra ../public/admin/editor.js và editor.css
export default defineConfig({
  publicDir: false,
  build: {
    outDir: '../public/admin', emptyOutDir: true, cssCodeSplit: false,
    lib: { entry: 'src/admin/editor.js', name: 'PostEditor', formats: ['iife'], fileName: () => 'editor.js' },
    rollupOptions: { output: { assetFileNames: 'editor.[ext]' } },
  },
});
