import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  // In dev the console talks to the backend (supabase/dev, port 8787).
  server: { proxy: { '/api': 'http://localhost:8787' } },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: { input: { main: 'index.html', app: 'app.html', sphere: 'sphere.html' } },
  },
})
