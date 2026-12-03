import type { ContainerDef, ContentPack, ContentPackIndex } from './types'
import { buildIndexWithLegacy } from './contentPack'
import { cylinderGeometry } from './geometry'

/**
 * 库本地覆盖（US-56～58、D-78/D-79、BR-21）。
 *
 * 键：`localStorage["biolab-library-v1"]`
 * - deletedBuiltinIds：已删除的内置定义 id（试剂/容器/设备；删试剂时含其库存瓶）
 * - customContainers：界面新建的自定义耗材（容器类，可放置）
 *
 * 有效库 = 内容包 − 已删 + 自定义新增。删除不改动作序列；台上旧实例在重放中
 * 以「未知」存活（replay PLACE：缺定义仍建实例）。
 */

export const LIBRARY_STORAGE_KEY = 'biolab-library-v1'

export interface LibraryOverlay {
  deletedBuiltinIds: string[]
  customContainers: ContainerDef[]
}

export const EMPTY_OVERLAY: LibraryOverlay = {
  deletedBuiltinIds: [],
  customContainers: [],
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseLibraryOverlay(raw: unknown): LibraryOverlay {
  if (!isRecord(raw)) return { deletedBuiltinIds: [], customContainers: [] }
  const deleted = Array.isArray(raw.deletedBuiltinIds)
    ? raw.deletedBuiltinIds.filter((id): id is string => typeof id === 'string')
    : []
  const customs = Array.isArray(raw.customContainers)
    ? (raw.customContainers as ContainerDef[])
    : []
  return { deletedBuiltinIds: [...new Set(deleted)], customContainers: customs }
}

export function loadLibraryOverlay(): LibraryOverlay {
  try {
    if (typeof localStorage === 'undefined') return { deletedBuiltinIds: [], customContainers: [] }
    const raw = localStorage.getItem(LIBRARY_STORAGE_KEY)
    if (!raw) return { deletedBuiltinIds: [], customContainers: [] }
    return parseLibraryOverlay(JSON.parse(raw))
  } catch {
    return { deletedBuiltinIds: [], customContainers: [] }
  }
}

export function saveLibraryOverlay(overlay: LibraryOverlay): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(overlay))
}

/** 把覆盖层应用到内容包：删内置（含试剂对应库存瓶）、并入自定义容器。不改入参。 */
export function applyLibraryOverlay(pack: ContentPack, overlay: LibraryOverlay): ContentPack {
  const deleted = new Set(overlay.deletedBuiltinIds)
  if (deleted.size === 0 && overlay.customContainers.length === 0) return pack

  const reagents = pack.reagents.filter((r) => !deleted.has(r.id))
  const reagentIds = new Set(reagents.map((r) => r.id))
  const containers = pack.containers
    .filter((c) => !deleted.has(c.id))
    .filter((c) => !(c.stock && c.reagentId && !reagentIds.has(c.reagentId)))
  const equipment = pack.equipment.filter((e) => !deleted.has(e.id))

  const existingContainerIds = new Set(containers.map((c) => c.id))
  const custom = overlay.customContainers.filter(
    (c) => !existingContainerIds.has(c.id) && !deleted.has(c.id),
  )

  return {
    ...pack,
    reagents,
    containers: [...containers, ...custom],
    equipment,
  }
}

/** 有效库索引：覆盖层 + 内容包合成。 */
export function buildOverlayIndex(pack: ContentPack, overlay: LibraryOverlay): ContentPackIndex {
  return buildIndexWithLegacy(applyLibraryOverlay(pack, overlay))
}

/** 删除内置试剂时一并记入其库存瓶 id。 */
export function deletedIdsForReagent(reagentId: string): string[] {
  return [reagentId, `bottle-${reagentId}`]
}

/** 校验并构造自定义耗材（容器类，可放置；US-58）。 */
export function validateCustomContainer(input: {
  name: string
  capacityUl: number
  singleUse: 'none' | 'container'
  visual: string
}): { ok: boolean; message: string; def?: ContainerDef } {
  const name = input.name.trim()
  if (!name) return { ok: false, message: '请填写耗材名称' }
  if (!Number.isFinite(input.capacityUl) || input.capacityUl <= 0) {
    return { ok: false, message: '容量必须大于 0' }
  }
  const kindMap: Record<string, ContainerDef['kind']> = {
    flask: 'flask',
    tube: 'tube',
    dish: 'dish',
    beaker: 'beaker',
    wellplate: 'wellplate',
  }
  const kind = kindMap[input.visual]
  if (!kind) return { ok: false, message: '外观类型不合法' }

  const id = `custom-ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  const heightMm = kind === 'dish' ? 15 : kind === 'flask' ? 176 : 120
  const def: ContainerDef = {
    id,
    name,
    shortName: name.slice(0, 6),
    kind,
    visual: input.visual,
    material: 'plastic',
    capacityUl: input.capacityUl,
    recommendedFillRatio: [0.1, 0.8],
    defaultSealId: 'screw-cap',
    initialSealState: 'open',
    singleUse: input.singleUse,
    stock: false,
    geometry: cylinderGeometry(input.capacityUl, heightMm, 2),
  }
  return { ok: true, message: `已新建耗材「${name}」`, def }
}
