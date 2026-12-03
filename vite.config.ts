import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { contentPackJsonPlugin } from './plugins/contentPackJson'

export default defineConfig(({ mode }) => ({
  // GitHub Pages 项目站点：https://dxl-flash.github.io/shiyanshi/
  // 生产构建/预览带子路径前缀；本地开发与 e2e（vitest mode=test）保持根路径。
  base: mode === 'production' ? '/shiyanshi/' : '/',
  plugins: [contentPackJsonPlugin(), react()],
  server: { host: '0.0.0.0', port: 5173 },
}))
