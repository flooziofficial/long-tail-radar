import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    server: {
      proxy: {
        '/cg': {
          target: 'https://pro-api.coingecko.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/cg/, '/api/v3'),
          headers: { 'x-cg-pro-api-key': env.COINGECKO_API_KEY },
        },
      },
    },
  }
})