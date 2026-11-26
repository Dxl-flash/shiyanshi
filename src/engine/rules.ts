import type { LabAction, LabState } from '../types'

/**
 * 反应规则插槽。
 *
 * 现在故意留空：所有操作只改变"看得见的状态"（液面、颜色、位置、参数）。
 * 以后你可以在这里添加规则，例如：
 *
 *   export const rules: Rule[] = [
 *     (action, state) => {
 *       if (action.type !== 'ADD') return null
 *       // 在这里写你的反应逻辑，返回要修改的状态片段
 *       return null
 *     },
 *   ]
 *
 * 规则不改动界面、不改动操作引擎，只接收动作和当前状态，返回状态补丁。
 */
export type Rule = (action: LabAction, state: LabState) => Partial<LabState> | null

export const rules: Rule[] = []

export function applyRules(action: LabAction, state: LabState): LabState {
  let next = state
  for (const rule of rules) {
    const patch = rule(action, next)
    if (patch) next = { ...next, ...patch }
  }
  return next
}
