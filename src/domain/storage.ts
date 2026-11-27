import type { ContentPackIndex, RuntimeConfig } from './types'
import { createArchive, emptyArchive, parseArchive, serializeArchive, type ArchiveV2 } from './archive'
import { migrateV1ToV2 } from './migrate'

/**
 * 存储适配器（spec 7.1、data-formats 2.6）。
 *
 * 业务层只通过这个接口存取，不直接碰 localStorage；以后换后端只换实现。
 */

export interface PlanSummary {
  id: string
  name: string
  updatedAt: string
  steps: number
}

export interface LoadResult {
  archive: ArchiveV2 | null
  notice?: string
}

export interface ImportResult {
  archive: ArchiveV2 | null
  notice?: string
}

export interface StorageAdapter {
  loadCurrent(): LoadResult
  /** 返回是否保存成功；失败时业务层提示但不阻断实验（TC-API-STORE-007）。 */
  saveCurrent(archive: ArchiveV2): boolean
  listPlans(): PlanSummary[]
  savePlan(archive: ArchiveV2): string
  deletePlan(id: string): void
  exportPlan(archive: ArchiveV2): string
  importPlan(text: string): ImportResult
}

interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const KEY_CURRENT = 'biolab-archive-v2'
const KEY_PLANS = 'biolab-plans-v2'
const KEY_PLAN_PREFIX = 'biolab-plan-v2:'
const KEY_OLD_SESSION = 'biolab-session-v1'

function memoryStorage(): StorageLike {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value) },
    removeItem: (key) => { data.delete(key) },
  }
}

export interface LocalStorageAdapterOptions {
  index: ContentPackIndex
  storage?: StorageLike
  now?: () => string
  defaultConfig?: RuntimeConfig
}

export function createLocalStorageAdapter(options: LocalStorageAdapterOptions): StorageAdapter {
  const { index } = options
  const storage = options.storage ?? (typeof localStorage !== 'undefined' ? localStorage : memoryStorage())
  const now = options.now ?? (() => new Date().toISOString())

  function fromRaw(raw: unknown): LoadResult {
    const parsed = parseArchive(raw)
    if (parsed.archive) return { archive: parsed.archive }
    if (parsed.legacy) {
      const migrated = migrateV1ToV2(parsed.legacy, index, now())
      if (migrated.archive) {
        return { archive: migrated.archive, notice: '已把旧存档迁移到新格式' }
      }
      return { archive: null, notice: migrated.errors.join('；') || '旧存档迁移失败' }
    }
    return { archive: null, notice: parsed.errors.join('；') || '存档损坏' }
  }

  return {
    loadCurrent() {
      try {
        const raw = storage.getItem(KEY_CURRENT)
        if (raw) {
          const result = fromRaw(JSON.parse(raw))
          if (result.archive) return result
          return { archive: emptyArchive(index.pack, now()), notice: result.notice }
        }
        const old = storage.getItem(KEY_OLD_SESSION)
        if (old) {
          const parsed = JSON.parse(old) as { actions?: unknown; cursor?: number }
          const migrated = migrateV1ToV2({ version: 1, actions: parsed.actions ?? [], cursor: parsed.cursor }, index, now())
          if (migrated.archive) {
            storage.setItem(KEY_CURRENT, serializeArchive(migrated.archive))
            return { archive: migrated.archive, notice: '已把旧实验迁移到新格式' }
          }
          return { archive: emptyArchive(index.pack, now()), notice: migrated.errors.join('；') }
        }
        return { archive: emptyArchive(index.pack, now()) }
      } catch {
        return { archive: emptyArchive(index.pack, now()), notice: '存档损坏，已从空实验台开始' }
      }
    },

    saveCurrent(archive) {
      try {
        storage.setItem(KEY_CURRENT, serializeArchive(archive))
        return true
      } catch {
        // 存储不可用或配额满：不阻断实验（TC-API-STORE-007），由业务层提示。
        return false
      }
    },

    listPlans() {
      try {
        const raw = storage.getItem(KEY_PLANS)
        if (!raw) return []
        const parsed = JSON.parse(raw) as PlanSummary[]
        return Array.isArray(parsed) ? parsed : []
      } catch {
        return []
      }
    },

    savePlan(archive) {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
      try {
        storage.setItem(`${KEY_PLAN_PREFIX}${id}`, serializeArchive(archive))
        const plans = this.listPlans()
        plans.push({ id, name: archive.name, updatedAt: archive.updatedAt, steps: archive.actions.length })
        storage.setItem(KEY_PLANS, JSON.stringify(plans))
      } catch {
        // 同上，不阻断实验。
      }
      return id
    },

    deletePlan(id) {
      try {
        storage.removeItem(`${KEY_PLAN_PREFIX}${id}`)
        const plans = this.listPlans().filter((plan) => plan.id !== id)
        storage.setItem(KEY_PLANS, JSON.stringify(plans))
      } catch {
        // 忽略。
      }
    },

    exportPlan(archive) {
      return serializeArchive(archive)
    },

    importPlan(text) {
      try {
        const raw = JSON.parse(text)
        const result = fromRaw(raw)
        if (result.archive) return { archive: result.archive, notice: result.notice }
        return { archive: null, notice: result.notice ?? '文件格式不正确' }
      } catch {
        return { archive: null, notice: '文件不是合法的 JSON' }
      }
    },
  }
}

/** 测试或以后接后端时使用：内存实现，行为与本地实现一致。 */
export function createMemoryAdapter(index: ContentPackIndex, now: () => string = () => new Date().toISOString()): StorageAdapter {
  return createLocalStorageAdapter({ index, storage: memoryStorage(), now })
}

export function archiveFromActions(
  index: ContentPackIndex,
  actions: ArchiveV2['actions'],
  config: RuntimeConfig,
  cursor?: number,
  now?: string,
): ArchiveV2 {
  return createArchive({
    actions,
    config,
    cursor,
    contentPack: index.pack,
    now,
  })
}
