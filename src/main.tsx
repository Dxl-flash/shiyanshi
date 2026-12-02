import React from 'react'
import ReactDOM from 'react-dom/client'
import { applyCatalog } from './data/catalog'
import { buildIndexWithLegacy, loadContentPack } from './domain/contentPack'
import { loadConfig } from './domain/config'
import { labStore } from './engine/store'
import { PackErrorPage } from './components/PackErrorPage'
import './styles.css'

/**
 * 启动流程（spec 3.4 第 5 步、BR-20）：
 * fetch 全局配置（非法/缺失用默认并提示）→ fetch 站点内容包 → 校验 →
 * 刷新界面目录与 store 索引 → 渲染实验台。
 * 内容包校验失败进入只读错误页，列出文件、条目、字段、原因。
 */
// BASE_URL 随 vite.config 的 base 变化（本地 '/'，GitHub Pages '/shiyanshi/'）。
const BASE = import.meta.env.BASE_URL
const PACK_URL = `${BASE}content/content-pack.json`
const PACK_FILE = 'content/content-pack.json'
const CONFIG_URL = `${BASE}config/app.json`
const CONFIG_FILE = 'config/app.json'

async function boot(): Promise<void> {
  const root = ReactDOM.createRoot(document.getElementById('root')!)
  const fail = (errors: string[]) => root.render(<PackErrorPage file={PACK_FILE} errors={errors} />)

  // 全局配置：缺失或非法时用默认值并提示，不阻断实验（BR-20、D-51）。
  try {
    const response = await fetch(CONFIG_URL, { cache: 'no-store' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const result = loadConfig(await response.json())
    labStore.useGlobalConfig(result.config)
    if (result.errors.length > 0) labStore.appendNotice(`${CONFIG_FILE}: ${result.errors.join('；')}，已使用默认值`)
  } catch (error) {
    labStore.appendNotice(`${CONFIG_FILE}: 无法读取（${error instanceof Error ? error.message : String(error)}），已使用默认值`)
  }

  try {
    const response = await fetch(PACK_URL, { cache: 'no-store' })
    if (!response.ok) throw new Error(`HTTP ${response.status}（无法读取 ${PACK_URL}）`)
    const raw: unknown = await response.json()
    const result = loadContentPack(raw)
    if (!result.pack) {
      fail(result.errors.map((error) => `${PACK_FILE}: ${error}`))
      return
    }
    applyCatalog(result.pack)
    labStore.useIndex(buildIndexWithLegacy(result.pack))
    const { default: App } = await import('./App')
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    )
    // 规则文件固定从站点 rules/rules.json 读取；第 2 步文件为空规则集。
    void labStore.loadRulesFromUrl()
  } catch (error) {
    fail([`${PACK_FILE}: ${error instanceof Error ? error.message : String(error)}`])
  }
}

void boot()
