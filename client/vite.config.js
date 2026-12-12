import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relativa: funciona en https://usuario.github.io/<repo>/ sin importar el nombre del repo
export default defineConfig({
  base: './',
  plugins: [react()],
});
