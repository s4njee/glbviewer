import { defineConfig } from 'vitest/config'
import solid from 'vite-plugin-solid'

export default defineConfig(({ mode }) => ({
  plugins: [solid()],
  base: './',
  publicDir: mode === 'release' ? 'public-release' : 'public',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
    css: true,
  },
}))
