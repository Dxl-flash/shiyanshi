import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // GitHub Pages 项目站点：https://dxl-flash.github.io/shiyanshi/
  base: '/shiyanshi/',
  plugins: [react()],
  server: { host: '0.0.0.0', port: 5173 },
})
