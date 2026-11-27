import type { ContentPackIndex } from '../domain/types'
import { DEFAULT_INDEX } from './defaultPack'

/**
 * 运行时内容包索引：启动 useIndex 与测试初始化时更新。
 * canvas/geometry 等渲染层经此读取真实几何（handoff：geometry 改为读内容包）。
 */
let index: ContentPackIndex = DEFAULT_INDEX

export function setCurrentIndex(next: ContentPackIndex): void {
  index = next
}

export function currentIndex(): ContentPackIndex {
  return index
}
