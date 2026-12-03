import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'

/**
 * 允许从 `public/content/content-pack.json` 同步 import，且不触发
 * Vite「Assets in public directory cannot be imported」警告（V11-E01）。
 *
 * 虚拟 id 刻意不以 `.json` 结尾，避免再被 vite:json 转换插件解析。
 * 唯一数据源仍是该 JSON 文件；运行时 main.tsx 仍 fetch。
 * 路径相对 `process.cwd()`（项目根，npm scripts 的工作目录）。
 */
const TARGET = 'public/content/content-pack.json'
const VIRTUAL = '\0content-pack-json'

export function contentPackJsonPlugin(): Plugin {
  return {
    name: 'content-pack-json',
    enforce: 'pre',
    resolveId(source: string, importer?: string) {
      if (source.startsWith('\0')) return null
      const norm = source.replace(/\\/g, '/')
      if (!norm.endsWith(TARGET)) return null
      // 相对 importer 解析，确认落在仓库根的 public 下
      if (importer) {
        const abs = resolve(importer, '..', source).replace(/\\/g, '/')
        if (!abs.endsWith(TARGET)) return null
      }
      return VIRTUAL
    },
    load(id: string) {
      if (id !== VIRTUAL) return null
      const file = join(process.cwd(), TARGET)
      const raw = readFileSync(file, 'utf8')
      JSON.parse(raw)
      return `export default ${raw}`
    },
  }
}
