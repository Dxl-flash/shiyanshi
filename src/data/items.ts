import type { ActionType, ItemDef } from '../types'

export const CATEGORY_LABELS: Record<string, string> = {
  consumable: '耗材',
  equipment: '设备',
  reagent: '试剂',
}

export const ACTION_LABELS: Record<ActionType, string> = {
  PLACE: '放置',
  MOVE: '移动',
  REMOVE: '丢弃',
  ADD: '加液',
  PARAM: '设置参数',
  CAP: '盖盖',
  SHAKE: '震荡',
  CENTRIFUGE: '离心',
  INCUBATE: '孵育',
  WAIT: '等待',
  OBSERVE: '观察',
}

/**
 * 器材目录：第 5 起由内容包派生（data/catalog.ts 的 buildItemDefs），
 * 经 setItems 在启动/测试初始化时填充。ITEMS 用 let 导出（ESM 活绑定），
 * ITEM_MAP 原地重建保持对象引用，既有 import 无需改动。
 */
export let ITEMS: ItemDef[] = []

export const ITEM_MAP: Record<string, ItemDef> = {}

export function setItems(items: ItemDef[]): void {
  ITEMS = items
  for (const key of Object.keys(ITEM_MAP)) delete ITEM_MAP[key]
  for (const item of items) ITEM_MAP[item.id] = item
}
