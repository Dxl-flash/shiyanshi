import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { contentPackJsonPlugin } from './plugins/contentPackJson'

export default defineConfig({
  plugins: [contentPackJsonPlugin(), react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}', 'spikes/**/*.test.{ts,tsx}'],
    exclude: ['tests/e2e/**', 'node_modules/**', 'dist/**'],
    restoreMocks: true,
  },
})
