// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // Sin compresión: con ella se pierden los espacios entre texto y etiquetas en saltos de línea
  compressHTML: false,
  vite: {
    plugins: [tailwindcss()],
  },
});
