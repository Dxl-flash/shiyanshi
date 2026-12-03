import packJson from '../../public/content/content-pack.json'
import { buildIndexWithLegacy, loadContentPack } from '../domain/contentPack'
import type { ContentPack, ContentPackIndex } from '../domain/types'

/**
 * 正式首版内容包（第 5 步，spec 3.4 X1）。
 *
 * 唯一数据源是 `public/content/content-pack.json`（站点路径 content/content-pack.json）。
 * 浏览器运行时由 main.tsx fetch 后 labStore.useIndex 刷新；
 * 这里的同步 import 供单元测试与模块加载时的默认值使用。
 * 构建期经 `plugins/contentPackJson.ts` 读入，避免 Vite public import 警告（V11-E01）。
 * 数据文件非法时立即抛错（测试与开发尽早失败；线上由启动校验转只读错误页）。
 */

const loaded = loadContentPack(packJson)
if (!loaded.pack) {
  throw new Error(`content-pack.json 非法：\n${loaded.errors.join('\n')}`)
}

export const DEFAULT_PACK: ContentPack = loaded.pack
export const DEFAULT_INDEX: ContentPackIndex = buildIndexWithLegacy(DEFAULT_PACK)
