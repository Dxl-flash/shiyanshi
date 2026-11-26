/**
 * 操作台底部的取用点（spec 6.1、D-74）。
 *
 * 这些是界面上的固定模型，不是实例：不进存档、不能拖动、不能装液体。
 * 绘制和命中检测共用这一份布局。
 */

export type DockKey = 'tip' | 'serological' | 'syringe' | 'filter'

export interface DockItem {
  key: DockKey
  label: string
  x: number
  y: number
  w: number
  h: number
}

const WIDTHS: Record<DockKey, number> = {
  tip: 78,
  serological: 86,
  syringe: 64,
  filter: 68,
}

const LABELS: Record<DockKey, string> = {
  tip: '枪头盒',
  serological: '移液管盒',
  syringe: '注射器',
  filter: '滤器盒',
}

const ORDER: DockKey[] = ['tip', 'serological', 'syringe', 'filter']
const GAP = 14
const START_X = 22
const HEIGHT = 46

export function dockLayout(width: number, height: number): DockItem[] {
  const y = Math.max(20, height - 88)
  let x = START_X
  const items: DockItem[] = []
  for (const key of ORDER) {
    const w = WIDTHS[key]
    if (x + w > width - 20) break
    items.push({ key, label: LABELS[key], x, y, w, h: HEIGHT })
    x += w + GAP
  }
  return items
}

export function dockHit(width: number, height: number, x: number, y: number): DockKey | null {
  for (const item of dockLayout(width, height)) {
    if (x >= item.x && x <= item.x + item.w && y >= item.y && y <= item.y + item.h + 18) {
      return item.key
    }
  }
  return null
}

export function dockShelf(width: number, height: number): { x: number; y: number; w: number; h: number } {
  const items = dockLayout(width, height)
  const last = items[items.length - 1]
  return {
    x: 12,
    y: Math.max(10, height - 100),
    w: last ? last.x + last.w + 10 : 0,
    h: 88,
  }
}
