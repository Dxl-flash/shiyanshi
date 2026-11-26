import type { ContentPackIndex, ContainerDef, DomainState, InstanceState, RuntimeConfig } from './types'

/** 领域状态的基础操作。 */

let uidCounter = 0

export function newUid(prefix = 'obj'): string {
  uidCounter += 1
  return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}`
}

export function createEmptyState(config: RuntimeConfig): DomainState {
  return {
    instances: [],
    actions: [],
    cursor: 0,
    config,
    invalidActionIds: [],
  }
}

export function findInstance(state: DomainState, uid: string | undefined): InstanceState | undefined {
  if (!uid) return undefined
  return state.instances.find((instance) => instance.uid === uid)
}

export function replaceInstance(state: DomainState, uid: string, patch: Partial<InstanceState>): DomainState {
  return {
    ...state,
    instances: state.instances.map((instance) => (instance.uid === uid ? { ...instance, ...patch } : instance)),
  }
}

export function removeInstance(state: DomainState, uid: string): DomainState {
  return { ...state, instances: state.instances.filter((instance) => instance.uid !== uid) }
}

export function containerDefOf(index: ContentPackIndex, instance: InstanceState | undefined): ContainerDef | undefined {
  if (!instance) return undefined
  return index.containers.get(instance.defId)
}

export function equipmentDefOf(index: ContentPackIndex, instance: InstanceState | undefined) {
  if (!instance) return undefined
  return index.equipment.get(instance.defId)
}

export function isContainer(index: ContentPackIndex, instance: InstanceState | undefined): boolean {
  return Boolean(instance && index.containers.has(instance.defId))
}

export function isEquipment(index: ContentPackIndex, instance: InstanceState | undefined): boolean {
  return Boolean(instance && index.equipment.has(instance.defId))
}

/**
 * 找台面空位（BR-07）。用固定网格扫描，保证重放确定性；
 * 第 3 步有真实碰撞区域后再替换。
 */
export function findFreeSpot(
  state: DomainState,
  index: ContentPackIndex,
  container: ContainerDef,
  area = { width: 900, height: 600 },
): { x: number; y: number } {
  const stepX = 110
  const stepY = 120
  const startX = 40
  const startY = 40
  const size = footprintOf(container)
  const cols = Math.max(1, Math.floor((area.width - startX) / stepX))
  const rows = Math.max(1, Math.floor((area.height - startY) / stepY))

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = startX + col * stepX
      const y = startY + row * stepY
      if (x + size.width > area.width || y + size.height > area.height) continue
      const occupied = state.instances.some((instance) => {
        const other = index.containers.get(instance.defId) ?? index.equipment.get(instance.defId)
        const otherSize = other ? footprintOf(other) : { width: 80, height: 90 }
        return (
          x < instance.x + otherSize.width &&
          x + size.width > instance.x &&
          y < instance.y + otherSize.height &&
          y + size.height > instance.y
        )
      })
      if (!occupied) return { x, y }
    }
  }
  return { x: startX, y: startY }
}

function footprintOf(def: ContainerDef | { geometry?: unknown; footprintMm?: { width: number; depth: number }; visual?: string }): { width: number; height: number } {
  if ('footprintMm' in def && def.footprintMm) {
    return { width: Math.max(40, def.footprintMm.width / 3), height: Math.max(40, def.footprintMm.depth / 3) }
  }
  const visual = 'visual' in def ? def.visual : undefined
  if (visual === 'flask') return { width: 74, height: 96 }
  if (visual === 'tube') return { width: 34, height: 88 }
  if (visual === 'dish') return { width: 88, height: 30 }
  if (visual === 'beaker') return { width: 64, height: 76 }
  if (visual === 'bottle') return { width: 52, height: 88 }
  if (visual === 'wellplate') return { width: 98, height: 64 }
  return { width: 80, height: 90 }
}
