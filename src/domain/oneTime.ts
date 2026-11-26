import type { Action } from './types'

/**
 * 一次性用品状态由历史推导（D-53）。
 *
 * 每条取液类动作记录「本条使用全新工具」和工具标识；重放到某一步
 * 就能算出此刻它是否还能用。`legacy-panel` 是第 2 步旧面板的兼容标识，
 * 不参与一次性状态。
 */

export interface OneTimeUsage {
  usedTools: Set<string>
  usedFilters: Set<string>
  usedContainers: Set<string>
}

export function deriveOneTimeUsage(actions: Action[], upto = actions.length): OneTimeUsage {
  const usedTools = new Set<string>()
  const usedFilters = new Set<string>()
  const usedContainers = new Set<string>()

  for (let index = 0; index < Math.min(upto, actions.length); index += 1) {
    const action = actions[index]
    if (action.deleted) continue

    if (action.type === 'ADD_LIQUID') {
      const { toolId, filterId } = action.payload
      const targetUid = action.targetUid
      // 动作提交后工具就进入「已使用」；下一次是否允许由校验层看 freshTool 决定。
      if (toolId && toolId !== 'legacy-panel') usedTools.add(toolId)
      if (filterId) usedFilters.add(filterId)
      if (targetUid) usedContainers.add(targetUid)
    }

    if (action.type === 'POUR') {
      usedContainers.add(action.targetUid)
      usedContainers.add(action.payload.sourceUid)
    }
  }

  return { usedTools, usedFilters, usedContainers }
}

/** 工具是否已经被本步之前的历史用过（仅对一次性工具类有意义）。 */
export function isToolUsed(usage: OneTimeUsage, toolId: string): boolean {
  return toolId !== 'legacy-panel' && usage.usedTools.has(toolId)
}

export function isFilterUsed(usage: OneTimeUsage, filterId: string): boolean {
  return usage.usedFilters.has(filterId)
}
