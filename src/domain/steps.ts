import type { Action } from './types'

/**
 * 步骤管理（BR-15）：删除/恢复只改标记，不新增步骤、不改顺序。
 *
 * 失效步骤由 replay 在重放时推导，不写进存档。
 */

export function setDeleted(actions: Action[], id: string, deleted: boolean): Action[] {
  return actions.map((action) => (action.id === id ? { ...action, deleted } : action))
}

export function deleteAction(actions: Action[], id: string): Action[] {
  return setDeleted(actions, id, true)
}

export function restoreAction(actions: Action[], id: string): Action[] {
  return setDeleted(actions, id, false)
}

/**
 * 「从这里继续」：移除该步之后的步骤（调用方负责把它放进可撤销栈）。
 * 第 2 步只提供纯函数，时间线菜单在第 3 步接上。
 */
export function truncateAfter(actions: Action[], id: string): Action[] {
  const index = actions.findIndex((action) => action.id === id)
  if (index < 0) return [...actions]
  return actions.slice(0, index + 1)
}
