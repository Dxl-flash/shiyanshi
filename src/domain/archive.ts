import type { Action, ContentPack, ReagentDef, RuntimeConfig } from './types'
import { DEFAULT_CONFIG } from './types'

/**
 * 存档 v2（data-formats 2）。
 *
 * 档案只存动作序列和元信息；实例状态由重放得到。删除只改动作的 deleted
 * 标记，失效状态不写入存档（BR-15）。
 */

export interface ArchiveV2 {
  formatVersion: 2
  appVersion: string
  name: string
  createdAt: string
  updatedAt: string
  contentPack: { id: string; version: string }
  ruleSetVersion: string
  config: RuntimeConfig
  customReagents: ReagentDef[]
  actions: Action[]
  captionOverrides: Record<string, string>
  cursor: number
}

export interface CreateArchiveInput {
  actions: Action[]
  config: RuntimeConfig
  cursor?: number
  name?: string
  contentPack: Pick<ContentPack, 'packId' | 'packVersion'>
  ruleSetVersion?: string
  customReagents?: ReagentDef[]
  captionOverrides?: Record<string, string>
  now?: string
  appVersion?: string
}

const ACTION_TYPES = new Set<string>([
  'PLACE', 'MOVE', 'OPEN', 'CLOSE', 'LABEL', 'ADD_LIQUID', 'POUR', 'LOAD_DEVICE', 'UNLOAD_DEVICE',
  'SET_PARAM', 'SET_DISPLAY_SCALE', 'START_DEVICE', 'STOP_DEVICE', 'WAIT_NOTE', 'DISCARD', 'OBSERVE', 'UNSUPPORTED',
  'SHAKE', 'CENTRIFUGE', 'INCUBATE',
])

/** 存档只保留约束两项；`recording` 是全局弹窗默认值，不进方案（US-64、D-51）。 */
function archiveConfig(config: RuntimeConfig): RuntimeConfig {
  return {
    constraintMode: config.constraintMode,
    overflowPolicy: config.overflowPolicy,
  }
}

export function createArchive(input: CreateArchiveInput): ArchiveV2 {
  const now = input.now ?? new Date().toISOString()
  return {
    formatVersion: 2,
    appVersion: input.appVersion ?? '0.1.0',
    name: input.name ?? '未命名实验',
    createdAt: now,
    updatedAt: now,
    contentPack: { id: input.contentPack.packId, version: input.contentPack.packVersion },
    ruleSetVersion: input.ruleSetVersion ?? 'none',
    config: archiveConfig(input.config),
    customReagents: input.customReagents ?? [],
    actions: input.actions,
    captionOverrides: input.captionOverrides ?? {},
    cursor: Math.max(0, Math.min(input.cursor ?? input.actions.length, input.actions.length)),
  }
}

export function serializeArchive(archive: ArchiveV2): string {
  return JSON.stringify(archive, null, 2)
}

export interface ParseArchiveResult {
  archive: ArchiveV2 | null
  errors: string[]
  /** 旧格式，需要先迁移。 */
  legacy?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRuntimeConfig(value: unknown): value is RuntimeConfig {
  return isRecord(value)
    && (value.constraintMode === 'block' || value.constraintMode === 'warn' || value.constraintMode === 'off')
    && (value.overflowPolicy === 'partial' || value.overflowPolicy === 'block' || value.overflowPolicy === 'overflow')
}

export function parseArchive(raw: unknown): ParseArchiveResult {
  if (!isRecord(raw)) return { archive: null, errors: ['存档不是对象'] }

  if (typeof raw.formatVersion === 'number' && raw.formatVersion > 2) {
    return { archive: null, errors: ['存档来自更高版本，无法加载'] }
  }

  const looksLegacy = raw.formatVersion === 1
    || raw.version === 1
    || (raw.formatVersion === undefined && Array.isArray(raw.actions))
  if (looksLegacy) return { archive: null, errors: [], legacy: raw }

  if (raw.formatVersion !== 2) {
    return { archive: null, errors: ['缺少或不支持的 formatVersion'] }
  }

  const errors: string[] = []
  if (typeof raw.name !== 'string' || !raw.name.trim()) errors.push('缺少方案名称')
  if (typeof raw.createdAt !== 'string') errors.push('缺少创建时间')
  if (typeof raw.updatedAt !== 'string') errors.push('缺少修改时间')
  if (!isRecord(raw.contentPack) || typeof raw.contentPack.id !== 'string' || typeof raw.contentPack.version !== 'string') {
    errors.push('缺少内容包引用')
  }
  if (typeof raw.ruleSetVersion !== 'string') errors.push('缺少规则集版本')
  if (!isRuntimeConfig(raw.config)) errors.push('配置不合法')
  if (!Array.isArray(raw.customReagents)) errors.push('customReagents 必须是数组')
  if (!Array.isArray(raw.actions)) errors.push('actions 必须是数组')
  if (!isRecord(raw.captionOverrides)) errors.push('captionOverrides 必须是对象')

  const actions: Action[] = []
  if (Array.isArray(raw.actions)) {
    raw.actions.forEach((item, index) => {
      if (!isRecord(item)) {
        errors.push(`第 ${index + 1} 个动作不是对象`)
        return
      }
      if (typeof item.id !== 'string' || !item.id) errors.push(`第 ${index + 1} 个动作缺少 id`)
      if (typeof item.type !== 'string' || !ACTION_TYPES.has(item.type)) {
        errors.push(`第 ${index + 1} 个动作类型未知：${String(item.type)}`)
        return
      }
      if (!isRecord(item.payload)) {
        errors.push(`第 ${index + 1} 个动作缺少 payload`)
        return
      }
      actions.push({
        ...(item as unknown as Action),
        note: typeof item.note === 'string' ? item.note : '',
        deleted: item.deleted === true,
        matchedRuleIds: Array.isArray(item.matchedRuleIds)
          ? item.matchedRuleIds.filter((id): id is string => typeof id === 'string')
          : [],
      })
    })
  }

  if (errors.length > 0) return { archive: null, errors }

  const contentPack = raw.contentPack as { id: string; version: string }
  const cursor = typeof raw.cursor === 'number' && Number.isFinite(raw.cursor) ? raw.cursor : actions.length
  return {
    archive: {
      formatVersion: 2,
      appVersion: typeof raw.appVersion === 'string' ? raw.appVersion : '0.1.0',
      name: raw.name as string,
      createdAt: raw.createdAt as string,
      updatedAt: raw.updatedAt as string,
      contentPack: { id: contentPack.id, version: contentPack.version },
      ruleSetVersion: raw.ruleSetVersion as string,
      config: archiveConfig(raw.config as RuntimeConfig),
      customReagents: raw.customReagents as ReagentDef[],
      actions,
      captionOverrides: raw.captionOverrides as Record<string, string>,
      cursor: Math.max(0, Math.min(cursor, actions.length)),
    },
    errors: [],
  }
}

export function emptyArchive(contentPack: Pick<ContentPack, 'packId' | 'packVersion'>, now?: string): ArchiveV2 {
  return createArchive({
    actions: [],
    config: { ...DEFAULT_CONFIG },
    contentPack,
    now,
  })
}
