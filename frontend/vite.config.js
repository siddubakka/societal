import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.LIFELINE_API_TARGET || loadEnv(mode, process.cwd(), '').LIFELINE_API_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
}))
