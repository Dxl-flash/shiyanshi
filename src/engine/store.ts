import { useSyncExternalStore } from 'react'
import type { ItemInstance, LabState, Snapshot } from '../types'
import { ITEM_MAP } from '../data/items'
import type { Action, Command, CommandResult, ContentPackIndex, DomainState, RecordingDefaults, ReagentDef, RuntimeConfig } from '../domain/types'
import { DEFAULT_CONFIG, DEFAULT_RECORDING } from '../domain/types'
import { DEFAULT_INDEX } from '../data/defaultPack'
import { setCurrentIndex } from '../data/currentIndex'
import { applyCatalog } from '../data/catalog'
import { withCustomReagents } from '../domain/customReagents'
import {
  buildOverlayIndex,
  deletedIdsForReagent,
  loadLibraryOverlay,
  saveLibraryOverlay,
  validateCustomContainer,
  type LibraryOverlay,
} from '../domain/libraryOverlay'
import { executeCommand } from '../domain/commands'
import { replay, type VisualEffectWithStep } from '../domain/replay'
import {
  EMPTY_RULE_SET,
  loadRuleSet,
  loadRuleSetFromUrl,
  validateRuleReagents,
  type RuleDef,
  type RuleSet,
} from '../domain/rules'
import {
  clearLocalRuleSet,
  hasLocalRuleSet,
  loadLocalRuleSet,
  nextLocalRuleSetVersion,
  saveLocalRuleSet,
} from '../domain/localRules'
import { clearAllEffects, startEffect } from '../canvas/effects'
import { legacyItemIdForDef, resolveLegacyItemId } from '../domain/contentPack'
import { createArchive, emptyArchive, parseArchive, serializeArchive, type ArchiveV2 } from '../domain/archive'
import { migrateV1ToV2 } from '../domain/migrate'
import { createLocalStorageAdapter, type StorageAdapter } from '../domain/storage'
import { deleteAction, restoreAction, truncateAfter } from '../domain/steps'
import { formatVolume, mlToUl } from '../domain/units'

/**
 * 状态仓：把领域层的纯函数包成界面可订阅的 store。
 *
 * 旧界面的每个操作都从这里进入新命令入口；界面只读 viewState，
 * 不再直接改实例。
 */

const STEP_DURATION_MS = 2000

function formatDuration(seconds: number): string {
  if (seconds >= 3600 && seconds % 3600 === 0) return `${seconds / 3600} 小时`
  if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} 分钟`
  return `${seconds} 秒`
}

export interface StoreFeedback {
  ok: boolean
  message?: string
  warnings: string[]
  transferredUl?: number
  remainingUl?: number
}

export interface TimelineStep {
  step: number
  actionId: string | null
  label: string
  deleted: boolean
  invalid: boolean
  matchedRuleIds: string[]
  /** 命中规则的展示名（时间线标注，spec 6.6）。 */
  matchedRuleNames: string[]
}

type OpSnapshot = { actions: Action[]; cursor: number }
type Op =
  | { kind: 'action' }
  | { kind: 'struct'; before: OpSnapshot; after: OpSnapshot }

function feedback(result: CommandResult): StoreFeedback {
  return {
    ok: result.ok,
    message: result.rejection?.message ?? (result.warnings.length > 0 ? result.warnings.join('；') : undefined),
    warnings: result.warnings,
    transferredUl: result.transferredUl,
    remainingUl: result.remainingUl,
  }
}

/** 规则代号格式：小写字母、数字、短横线（data-formats 1.1 标识约定）。 */
export const REAGENT_ID_PATTERN = /^[a-z0-9-]+$/

/**
 * 复制文本到剪贴板（界面「复制 id」用）。
 * 优先 Clipboard API；不可用时回退隐藏 textarea + execCommand。
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 权限/非安全上下文：走回退
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export class LabStore {
  private index: ContentPackIndex
  /** 内容包原始索引（不含自定义试剂）；自定义试剂在其上叠加派生。 */
  private baseIndex: ContentPackIndex
  /** 库本地覆盖（US-56～58）：删内置 + 自定义耗材，持久化在 localStorage。 */
  private libraryOverlay: LibraryOverlay = { deletedBuiltinIds: [], customContainers: [] }
  private adapter: StorageAdapter
  private archive: ArchiveV2
  private actions: Action[] = []
  private cursor = 0
  private config: RuntimeConfig = { ...DEFAULT_CONFIG }
  /** 规则文件原文（未按试剂表过滤）；换存档/改自定义试剂后重校验（D-63）。 */
  private rawRuleSet: RuleSet = EMPTY_RULE_SET
  /** 当前生效的规则集 = rawRuleSet 按「内容包 + 自定义试剂」过滤后。 */
  private ruleSet: RuleSet = EMPTY_RULE_SET
  private domainState: DomainState
  private viewState: LabState
  private listeners = new Set<() => void>()
  private pendingNotice: string | null = null
  /** 全局默认配置（config/app.json，BR-10/D-51）；仅空档（无动作）时应用。 */
  private globalConfig: RuntimeConfig | null = null
  /** 录制弹窗默认值（US-64）：来自 app.json recording，不随方案存档。 */
  private recordingDefaults: RecordingDefaults = { ...DEFAULT_RECORDING }
  /** 规则来源（US-55）：local=本地覆盖，file=站点文件，none=空。 */
  private ruleSource: 'local' | 'file' | 'none' = 'none'
  /** 撤销/重做操作栈：普通命令记光标，删除/恢复/继续记结构快照。 */
  private opLog: Op[] = []
  private redoLog: Op[] = []

  constructor(options: { index?: ContentPackIndex; adapter?: StorageAdapter; defer?: boolean } = {}) {
    this.baseIndex = options.index ?? DEFAULT_INDEX
    this.index = this.baseIndex
    this.libraryOverlay = loadLibraryOverlay()
    if (options.defer) {
      // 启动时先建空壳，待内容包 fetch 校验通过后由 useIndex 完成真正初始化，
      // 避免用未校验的包迁移本地存档。
      this.adapter = createLocalStorageAdapter({ index: this.index })
      this.archive = emptyArchive(this.index.pack)
      this.actions = []
      this.cursor = 0
      this.domainState = replay([], 0, this.index, this.config, this.ruleSet).state
      this.viewState = this.toViewState(this.domainState)
      return
    }
    this.adapter = options.adapter ?? createLocalStorageAdapter({ index: this.index })
    const loaded = this.adapter.loadCurrent()
    this.archive = loaded.archive ?? emptyArchive(this.index.pack)
    if (loaded.notice) this.pendingNotice = loaded.notice

    this.actions = this.archive.actions
    this.cursor = this.archive.cursor
    this.config = this.archive.config
    this.syncCustomIndex()
    this.revalidateRules()
    this.domainState = replay(this.actions, this.cursor, this.index, this.config, this.ruleSet).state
    this.viewState = this.toViewState(this.domainState)
    this.rebuildVisualEffects()
  }

  /** 追加启动提示（不覆盖已有提示）。 */
  appendNotice(text: string): void {
    this.pendingNotice = this.pendingNotice ? `${this.pendingNotice}；${text}` : text
  }

  /** 应用全局默认配置（config/app.json）；仅对无动作的空档生效（BR-10）。 */
  useGlobalConfig(config: RuntimeConfig): void {
    this.globalConfig = { ...config }
    if (this.archive.actions.length === 0) {
      // 存档 config 只保留约束两项；recording 是弹窗默认值（US-64），不进存档
      this.config = {
        constraintMode: config.constraintMode,
        overflowPolicy: config.overflowPolicy,
      }
    }
    if (config.recording) this.recordingDefaults = { ...config.recording }
  }

  /** 有效索引 = 内容包 − 库覆盖删除 + 自定义耗材 + 存档自定义试剂（US-56～58、BR-21）。 */
  private syncCustomIndex(): void {
    const overlaid = buildOverlayIndex(this.baseIndex.pack, this.libraryOverlay)
    const next = withCustomReagents(overlaid, this.archive.customReagents)
    this.index = next
    setCurrentIndex(next)
    applyCatalog(next.pack)
  }

  /**
   * 启动加载内容包后调用（spec 3.4 第 5 步）：替换索引、按新索引重载本地存档，
   * 存档引用的包版本与当前不一致时给出提示（data-formats 1.9）。
   */
  useIndex(index: ContentPackIndex): void {
    this.baseIndex = index
    this.libraryOverlay = loadLibraryOverlay()
    this.syncCustomIndex()
    this.adapter = createLocalStorageAdapter({ index: this.index })
    const loaded = this.adapter.loadCurrent()
    this.archive = loaded.archive ?? emptyArchive(index.pack)
    const versionMismatch =
      this.archive.contentPack.id !== index.pack.packId
      || this.archive.contentPack.version !== index.pack.packVersion
    const notices: string[] = []
    if (loaded.notice) notices.push(loaded.notice)
    if (versionMismatch && this.archive.actions.length > 0) {
      notices.push(
        `内容包版本已变化（存档 ${this.archive.contentPack.id}@${this.archive.contentPack.version} → 当前 ${index.pack.packId}@${index.pack.packVersion}）`,
      )
    }
    if (notices.length > 0) this.appendNotice(notices.join('；'))
    this.actions = this.archive.actions
    this.cursor = this.archive.cursor
    this.config = this.archive.config
    // 空档（尚无动作）采用全局默认配置的约束两项；有动作的存档保持其配置快照（BR-10）。
    // recording 不进 this.config / 存档（US-64）。
    if (this.archive.actions.length === 0 && this.globalConfig) {
      this.config = {
        constraintMode: this.globalConfig.constraintMode,
        overflowPolicy: this.globalConfig.overflowPolicy,
      }
    }
    this.ruleSet = this.rawRuleSet
    this.opLog = []
    this.redoLog = []
    this.syncCustomIndex()
    this.revalidateRules()
    this.domainState = replay(this.actions, this.cursor, this.index, this.config, this.ruleSet).state
    this.viewState = this.toViewState(this.domainState)
    this.rebuildVisualEffects()
    this.notify()
  }

  // —— 自定义试剂（TC-API-CUSTOM-001～005） ——

  /** 全部自定义试剂（随方案存档）。 */
  customReagents(): ReagentDef[] {
    return [...this.archive.customReagents]
  }

  /** 全部可用试剂（内置 + 当前存档自定义），按 id 排序，供界面显示「名称（id）」。 */
  listReagents(): ReagentDef[] {
    return [...this.index.reagents.values()].sort((a, b) => a.id.localeCompare(b.id))
  }

  /**
   * 规则代号是否可用（新建自定义试剂用）：
   * 格式 [a-z0-9-]+；且不与内容包内置或其它自定义试剂冲突。
   * excludeId 用于编辑时忽略自身（编辑既有试剂不改 id）。
   */
  isReagentIdAvailable(id: string, excludeId?: string): boolean {
    if (!REAGENT_ID_PATTERN.test(id)) return false
    if (id === excludeId) return true
    if (this.baseIndex.reagents.has(id)) return false
    return !this.archive.customReagents.some((item) => item.id === id)
  }

  /** 台上内容物引用某试剂的次数（删除前确认用，US-05）。 */
  reagentUsageCount(reagentId: string): number {
    let count = 0
    for (const instance of this.domainState.instances) {
      count += instance.contents.filter((part) => part.reagentId === reagentId).length
    }
    return count
  }

  /**
   * 新建/更新自定义试剂（US-03/04）。
   * id 与内容包内置试剂冲突时拒绝保存（data-formats 1.2）。
   */
  saveCustomReagent(input: {
    id?: string
    name: string
    color: string
    appearance: ReagentDef['appearance']
    bottleVolumeUl: number
    desc?: string
  }): { ok: boolean; message: string } {
    const name = input.name.trim()
    if (!name) return { ok: false, message: '请填写试剂名称' }
    if (!/^#[0-9a-fA-F]{6}$/.test(input.color)) return { ok: false, message: '颜色必须是 #RRGGBB 格式' }
    if (!Number.isFinite(input.bottleVolumeUl) || input.bottleVolumeUl <= 0) {
      return { ok: false, message: '瓶装量必须大于 0' }
    }
    const id = input.id ?? `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
    const existing = this.archive.customReagents.find((item) => item.id === id)
    if (!existing && this.baseIndex.reagents.has(id)) {
      return { ok: false, message: `id「${id}」与内容包内置试剂冲突，请更换名称` }
    }
    const reagent: ReagentDef = {
      id,
      name,
      shortName: name,
      color: input.color,
      appearance: input.appearance,
      bottleVolumeUl: input.bottleVolumeUl,
      source: 'custom',
      desc: input.desc?.trim() || undefined,
    }
    const customs = existing
      ? this.archive.customReagents.map((item) => (item.id === id ? reagent : item))
      : [...this.archive.customReagents, reagent]
    this.archive = { ...this.archive, customReagents: customs }
    this.syncCustomIndex()
    this.revalidateRules()
    this.recompute()
    return { ok: true, message: existing ? '已更新自定义试剂' : '已新建自定义试剂' }
  }

  /** 删除自定义试剂（US-05）；内置试剂不存在于 customReagents，天然拒绝。 */
  deleteCustomReagent(id: string): { ok: boolean; message: string } {
    const target = this.archive.customReagents.find((item) => item.id === id)
    if (!target) return { ok: false, message: '该试剂不是自定义试剂，不能删除' }
    this.archive = {
      ...this.archive,
      customReagents: this.archive.customReagents.filter((item) => item.id !== id),
    }
    this.syncCustomIndex()
    this.revalidateRules()
    this.recompute()
    return { ok: true, message: `已删除自定义试剂「${target.name}」` }
  }

  /** 台上引用某定义的实例数（删除前确认，US-56/57）。 */
  definitionUsageCount(defId: string): number {
    const legacy = this.index.defToLegacyItemId.get(defId) ?? defId
    return this.domainState.instances.filter(
      (instance) => instance.defId === defId || instance.defId === legacy,
    ).length
  }

  /**
   * 删除库条目：自定义试剂走存档；自定义耗材走覆盖层；内置试剂/容器/设备记入
   * deletedBuiltinIds（US-56、D-78）。不改动作序列；台上实例变「未知」（US-57）。
   */
  deleteLibraryItem(id: string): { ok: boolean; message: string } {
    // 1) 自定义试剂
    if (this.archive.customReagents.some((r) => r.id === id)) {
      return this.deleteCustomReagent(id)
    }
    // 2) 自定义耗材（覆盖层）
    const customCt = this.libraryOverlay.customContainers.find((c) => c.id === id)
    if (customCt) {
      this.libraryOverlay = {
        ...this.libraryOverlay,
        customContainers: this.libraryOverlay.customContainers.filter((c) => c.id !== id),
      }
      saveLibraryOverlay(this.libraryOverlay)
      this.syncCustomIndex()
      this.recompute()
      return { ok: true, message: `已删除自定义耗材「${customCt.name}」` }
    }
    // 3) 内置（须仍在 base 中存在）
    const inBase =
      this.baseIndex.reagents.has(id)
      || this.baseIndex.containers.has(id)
      || this.baseIndex.equipment.has(id)
    if (!inBase) return { ok: false, message: '该条目不存在或已删除' }
    const def = this.baseIndex.reagents.get(id)
      ?? this.baseIndex.containers.get(id)
      ?? this.baseIndex.equipment.get(id)
    const displayName = def && 'name' in def ? def.name : id
    const ids = this.baseIndex.reagents.has(id) ? deletedIdsForReagent(id) : [id]
    this.libraryOverlay = {
      ...this.libraryOverlay,
      deletedBuiltinIds: [...new Set([...this.libraryOverlay.deletedBuiltinIds, ...ids])],
    }
    saveLibraryOverlay(this.libraryOverlay)
    this.syncCustomIndex()
    this.revalidateRules()
    this.recompute()
    return { ok: true, message: `已删除「${displayName}」` }
  }

  /** 新建自定义耗材（US-58、D-79）：写入覆盖层 customContainers。 */
  saveCustomConsumable(input: {
    name: string
    capacityUl: number
    singleUse: 'none' | 'container'
    visual: string
  }): { ok: boolean; message: string } {
    const result = validateCustomContainer(input)
    if (!result.ok || !result.def) return { ok: false, message: result.message }
    if (
      this.baseIndex.containers.has(result.def.id)
      || this.libraryOverlay.customContainers.some((c) => c.id === result.def!.id)
    ) {
      return { ok: false, message: 'id 冲突，请重试' }
    }
    this.libraryOverlay = {
      ...this.libraryOverlay,
      customContainers: [...this.libraryOverlay.customContainers, result.def],
    }
    saveLibraryOverlay(this.libraryOverlay)
    this.syncCustomIndex()
    this.recompute()
    return { ok: true, message: result.message }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  getSnapshot = (): LabState => this.viewState

  private notify() {
    this.listeners.forEach((listener) => listener())
  }

  private toViewState(state: DomainState): LabState {
    return {
      instances: state.instances.map((instance) => this.toViewInstance(instance)),
      actions: this.actions,
      cursor: this.cursor,
    }
  }

  private toViewInstance(instance: DomainState['instances'][number]): ItemInstance {
    return {
      uid: instance.uid,
      itemId: legacyItemIdForDef(this.index, instance.defId),
      x: instance.x,
      y: instance.y,
      volumeUl: instance.volumeUl,
      contents: instance.contents.map((part) => ({ ...part })),
      capped: instance.sealState === 'closed',
      params: { ...instance.params },
      hostId: instance.hostId,
      running: instance.running,
      defId: instance.defId,
      label: instance.label,
      labelColor: instance.labelColor,
      sealId: instance.sealId,
      slotId: instance.slotId,
      displayScale: instance.displayScale,
    }
  }

  private syncArchive() {
    const now = new Date().toISOString()
    this.archive = {
      ...this.archive,
      actions: this.actions,
      cursor: this.cursor,
      config: this.config,
      ruleSetVersion: this.ruleSet.ruleSetVersion,
      updatedAt: now,
    }
    if (!this.adapter.saveCurrent(this.archive)) {
      // 存储配额满/不可用：提示但实验继续（TC-API-STORE-007）。
      this.pendingNotice = '保存失败：本地存储不可用或空间已满，实验可继续'
    }
  }

  /**
   * D-63：按「内容包 + 当前存档自定义试剂」重过滤规则。
   * 两边都不存在的试剂 → 跳过该条并提示（E-009）。
   */
  private revalidateRules(): void {
    const known = new Set<string>(this.index.reagents.keys())
    for (const reagent of this.archive.customReagents) known.add(reagent.id)
    const { ruleSet, errors } = validateRuleReagents(this.rawRuleSet, known)
    this.ruleSet = ruleSet
    if (errors.length > 0) this.appendNotice(errors.join('；'))
  }

  /**
   * 按当前 cursor 重建纯视觉表现（spec 7.4：回放重算，不进存档）。
   * 当前步从 now 起播；更早步骤的限时表现视为已播完，持续型保留。
   */
  private rebuildVisualEffects(effects?: VisualEffectWithStep[]): void {
    clearAllEffects()
    const list = effects ?? replay(
      this.actions,
      this.cursor,
      this.index,
      this.config,
      this.ruleSet,
    ).visualEffects
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const currentStep = this.cursor - 1
    for (const item of list) {
      const durationSec = item.spec.durationSec ?? 0
      let start = now
      if (durationSec > 0 && item.step < currentStep) {
        start = now - durationSec * 1000 - 1
      }
      startEffect(item.uid, item.spec, start)
    }
  }

  private recompute() {
    const result = replay(this.actions, this.cursor, this.index, this.config, this.ruleSet)
    // matchedRuleIds 随重放写回（删中间步后时间线标注同步更新）。
    this.actions = result.state.actions
    this.domainState = result.state
    this.viewState = this.toViewState(this.domainState)
    this.rebuildVisualEffects(result.visualEffects)
    this.syncArchive()
    this.notify()
  }

  private dispatch(command: Command): CommandResult {
    // 只把光标之前的动作交给命令层；撤销后又做新操作时，未来动作会被截断。
    const prefix = this.actions.slice(0, this.cursor)
    const prefixState = replay(prefix, prefix.length, this.index, this.config, this.ruleSet).state
    const result = executeCommand(prefixState, command, this.index, this.ruleSet)
    if (!result.ok) {
      this.pendingNotice = result.rejection?.message ?? '操作被拒绝'
      return result
    }
    this.actions = result.state.actions
    this.cursor = this.actions.length
    this.domainState = result.state
    this.viewState = this.toViewState(result.state)
    // 当前步视觉表现立即开播；更早的持续型仍在 effects 表里（未 clear）。
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    for (const item of result.visualEffects ?? []) {
      startEffect(item.uid, item.spec, now)
    }
    this.opLog.push({ kind: 'action' })
    this.redoLog = []
    this.syncArchive()
    this.notify()
    return result
  }

  private structuralChange(nextActions: Action[], nextCursor: number) {
    const before = { actions: this.actions, cursor: this.cursor }
    this.actions = nextActions
    this.cursor = Math.max(0, Math.min(nextCursor, nextActions.length))
    this.recompute()
    this.opLog.push({ kind: 'struct', before, after: { actions: this.actions, cursor: this.cursor } })
    this.redoLog = []
  }

  place(itemId: string, x: number, y: number): string {
    const defId = resolveLegacyItemId(this.index, itemId)
    const def = this.index.containers.get(defId) ?? this.index.equipment.get(defId)
    if (!def) {
      this.pendingNotice = `未知器材：${itemId}`
      return ''
    }
    const result = this.dispatch({ type: 'PLACE', itemId: defId, x, y })
    if (!result.ok || !result.action || !('targetUid' in result.action)) return ''
    return result.action.targetUid ?? ''
  }

  move(uid: string, x: number, y: number): StoreFeedback {
    return feedback(this.dispatch({ type: 'MOVE', uid, x, y }))
  }

  add(targetUid: string, reagentId: string, ml: number): StoreFeedback {
    const volumeUl = mlToUl(ml)
    const stock = this.domainState.instances.find((instance) => {
      const def = this.index.containers.get(instance.defId)
      return def?.stock && def.reagentId === reagentId
    })
    return feedback(this.dispatch({
      type: 'ADD_LIQUID',
      targetUid,
      sourceKind: 'stock',
      sourceUid: stock?.uid,
      reagentId,
      volumeUl,
      toolId: 'legacy-panel',
      freshTool: false,
    }))
  }

  setParam(uid: string, key: string, value: number): StoreFeedback {
    return feedback(this.dispatch({ type: 'SET_PARAM', uid, key, value }))
  }

  setDisplayScale(uid: string, scale: number): StoreFeedback {
    return feedback(this.dispatch({ type: 'SET_DISPLAY_SCALE', uid, scale }))
  }

  toggleCap(uid: string): StoreFeedback {
    return feedback(this.dispatch({ type: 'TOGGLE_SEAL', uid }))
  }

  useDevice(
    type: 'SHAKE' | 'CENTRIFUGE' | 'INCUBATE',
    deviceUid: string,
    containerUid: string,
    dx = 0,
    dy = -70,
  ): StoreFeedback {
    return feedback(this.dispatch({
      type: 'LEGACY_DEVICE',
      kind: type,
      deviceUid,
      containerUid,
      dx,
      dy,
    }))
  }

  wait(ms: number, note?: string): StoreFeedback {
    const durationSec = Math.max(1, Math.round(ms / 1000))
    return feedback(this.dispatch({ type: 'WAIT_NOTE', durationSec, text: note?.trim() || '等待' }))
  }

  observe(uid?: string, note?: string): StoreFeedback {
    return feedback(this.dispatch({ type: 'OBSERVE', uid, text: note?.trim() || '' }))
  }

  remove(uid: string): StoreFeedback {
    return feedback(this.dispatch({ type: 'DISCARD', uid }))
  }

  undo() {
    const op = this.opLog.pop()
    if (!op) {
      if (this.cursor === 0) return
      this.cursor -= 1
      this.recompute()
      this.redoLog.push({ kind: 'action' })
      return
    }
    if (op.kind === 'action') {
      if (this.cursor === 0) return
      this.cursor -= 1
      this.recompute()
    } else {
      this.actions = op.before.actions
      this.cursor = op.before.cursor
      this.recompute()
    }
    this.redoLog.push(op)
  }

  redo() {
    const op = this.redoLog.pop()
    if (!op) {
      if (this.cursor >= this.actions.length) return
      this.cursor += 1
      this.recompute()
      this.opLog.push({ kind: 'action' })
      return
    }
    if (op.kind === 'action') {
      if (this.cursor >= this.actions.length) return
      this.cursor += 1
      this.recompute()
    } else {
      this.actions = op.after.actions
      this.cursor = op.after.cursor
      this.recompute()
    }
    this.opLog.push(op)
  }

  seek(step: number) {
    const next = Math.max(0, Math.min(step, this.actions.length))
    if (next === this.cursor) return
    this.cursor = next
    this.recompute()
  }

  clear() {
    this.actions = []
    this.cursor = 0
    this.opLog = []
    this.redoLog = []
    this.recompute()
  }

  /** 删除/恢复步骤只改标记；删除/恢复/继续都进撤销栈（BR-15）。 */
  deleteStep(id: string) {
    this.structuralChange(deleteAction(this.actions, id), this.cursor)
  }

  restoreStep(id: string) {
    this.structuralChange(restoreAction(this.actions, id), this.cursor)
  }

  /** 「从这里继续」：移除该步之后的步骤，可撤销（BR-18）。 */
  continueFrom(id: string) {
    const position = this.actions.findIndex((action) => action.id === id)
    if (position < 0) return
    if (this.actions[position].deleted) return
    if (this.invalidActionIds().includes(id)) return
    this.structuralChange(truncateAfter(this.actions, id), position + 1)
  }

  label(uid: string, text: string, color?: string): StoreFeedback {
    return feedback(this.dispatch({ type: 'LABEL', uid, text, color }))
  }

  // —— 视频字幕覆盖（US-45、data-formats §2.4）：只影响导出视频，不改时间线摘要 ——

  /** 动作 id → 自定义字幕；空/缺省表示用默认摘要。 */
  getCaptions(): Record<string, string> {
    return { ...this.archive.captionOverrides }
  }

  getCaption(actionId: string): string | undefined {
    return this.archive.captionOverrides[actionId]
  }

  /** 写入/清除字幕覆盖；空白字符串 = 删除覆盖（回退默认）。 */
  setCaption(actionId: string, text: string): void {
    if (!this.actions.some((action) => action.id === actionId)) return
    const overrides = { ...this.archive.captionOverrides }
    const trimmed = text.trim()
    if (trimmed) overrides[actionId] = trimmed
    else delete overrides[actionId]
    this.archive = { ...this.archive, captionOverrides: overrides }
    this.syncArchive()
    this.notify()
  }

  /** 各步骤（0-based 下标）上规则表现的最长 durationSec，供录制拉长停留。 */
  effectDurationsByStep(): Map<number, number> {
    const result = replay(this.actions, this.actions.length, this.index, this.config, this.ruleSet)
    const map = new Map<number, number>()
    for (const item of result.visualEffects) {
      const dur = item.spec.durationSec ?? 0
      if (dur > 0) map.set(item.step, Math.max(map.get(item.step) ?? 0, dur))
    }
    return map
  }

  /**
   * 录制回放：按第 step 步重放结果重建视觉表现。
   * elapsed 为录制时钟（与 renderLab 的 time 同一时间基），不是 performance.now()。
   */
  syncEffectsForRecord(step: number, elapsed: number): void {
    clearAllEffects()
    const result = replay(this.actions, step, this.index, this.config, this.ruleSet)
    const currentStep = step - 1
    for (const item of result.visualEffects) {
      const durationSec = item.spec.durationSec ?? 0
      let start = elapsed
      if (durationSec > 0 && item.step < currentStep) {
        start = elapsed - durationSec * 1000 - 1
      }
      startEffect(item.uid, item.spec, start)
    }
  }

  /** 录制结束后恢复实时视图的效果时间基（performance.now）。 */
  refreshEffects(): void {
    this.rebuildVisualEffects()
  }

  toggleSeal(uid: string, sealId?: string): StoreFeedback {
    return feedback(this.dispatch({ type: 'TOGGLE_SEAL', uid, sealId }))
  }

  addLiquid(input: {
    targetUid?: string
    sourceKind: 'stock' | 'container'
    sourceUid?: string
    reagentId?: string
    volumeUl: number
    toolId: string
    freshTool: boolean
    filterId?: string
    freshFilter?: boolean
    toWaste?: boolean
  }): StoreFeedback {
    return feedback(this.dispatch({ type: 'ADD_LIQUID', ...input }))
  }

  pour(sourceUid: string, targetUid: string, volumeUl: number): StoreFeedback {
    return feedback(this.dispatch({ type: 'POUR', sourceUid, targetUid, volumeUl }))
  }

  loadDevice(deviceUid: string, containerUid: string, slotId: string): StoreFeedback {
    return feedback(this.dispatch({ type: 'LOAD_DEVICE', deviceUid, containerUid, slotId }))
  }

  unloadDevice(deviceUid: string, containerUid: string, slotId: string): StoreFeedback {
    return feedback(this.dispatch({ type: 'UNLOAD_DEVICE', deviceUid, containerUid, slotId }))
  }

  startDevice(deviceUid: string): StoreFeedback {
    return feedback(this.dispatch({ type: 'START_DEVICE', deviceUid }))
  }

  stopDevice(deviceUid: string): StoreFeedback {
    return feedback(this.dispatch({ type: 'STOP_DEVICE', deviceUid }))
  }

  waitNote(durationSec: number, text: string): StoreFeedback {
    return feedback(this.dispatch({ type: 'WAIT_NOTE', durationSec, text }))
  }

  invalidActionIds(): string[] {
    return replay(this.actions, this.actions.length, this.index, this.config, this.ruleSet).invalidActionIds
  }

  timelineSteps(): TimelineStep[] {
    const invalid = new Set(this.invalidActionIds())
    const nameOf = (id: string): string => this.ruleSet.rules.find((rule) => rule.id === id)?.name ?? id
    const steps: TimelineStep[] = [{
      step: 0,
      actionId: null,
      label: '初始状态',
      deleted: false,
      invalid: false,
      matchedRuleIds: [],
      matchedRuleNames: [],
    }]
    this.actions.forEach((action, index) => {
      steps.push({
        step: index + 1,
        actionId: action.id,
        label: this.summarize(action),
        deleted: action.deleted,
        invalid: invalid.has(action.id),
        matchedRuleIds: action.matchedRuleIds,
        matchedRuleNames: action.matchedRuleIds.map(nameOf),
      })
    })
    return steps
  }

  getAllActions(): Action[] {
    return [...this.actions]
  }

  getCursor(): number {
    return this.cursor
  }

  totalSteps(): number {
    return this.actions.length
  }

  getDomainState(): DomainState {
    return this.domainState
  }

  getIndex(): ContentPackIndex {
    return this.index
  }

  getConfig(): RuntimeConfig {
    return { ...this.config }
  }

  /** 录制弹窗默认值（US-64）：speed / holdSec / captions，来自全局 config。 */
  getRecordingDefaults(): RecordingDefaults {
    return { ...this.recordingDefaults }
  }

  instancesAt(step: number): ItemInstance[] {
    const state = replay(this.actions, step, this.index, this.config, this.ruleSet).state
    return state.instances.map((instance) => this.toViewInstance(instance))
  }

  stateAt(step: number): LabState {
    const state = replay(this.actions, step, this.index, this.config, this.ruleSet).state
    return {
      instances: state.instances.map((instance) => this.toViewInstance(instance)),
      actions: this.actions,
      cursor: Math.max(0, Math.min(step, this.actions.length)),
    }
  }

  snapshots(): Snapshot[] {
    const metas: Snapshot[] = [{ step: 0, label: '初始状态', time: 0 }]
    this.actions.forEach((action, index) => {
      metas.push({
        step: index + 1,
        label: this.summarize(action),
        time: (index + 1) * STEP_DURATION_MS,
      })
    })
    return metas
  }

  private summarize(action: Action): string {
    switch (action.type) {
      case 'PLACE': {
        const legacyId = legacyItemIdForDef(this.index, action.payload.itemId)
        return `放置 ${ITEM_MAP[legacyId]?.shortName ?? legacyId}`
      }
      case 'MOVE':
        return '移动'
      case 'OPEN':
        return '开盖'
      case 'CLOSE':
        return '盖盖'
      case 'LABEL':
        return action.payload.text ? `贴标签「${action.payload.text}」` : '清除标签'
      case 'ADD_LIQUID': {
        const name = action.payload.reagentId
          ? this.index.reagents.get(action.payload.reagentId)?.shortName ?? action.payload.reagentId
          : '液体'
        if (action.payload.toWaste) return `排液 ${formatVolume(action.payload.volumeUl)} ${name}`
        return `加 ${formatVolume(action.payload.volumeUl)} ${name}`
      }
      case 'POUR':
        return `倾倒 ${formatVolume(action.payload.volumeUl)}`
      case 'SET_PARAM': {
        const unit = this.paramUnit(action.payload.key)
        return `设为 ${action.payload.value}${unit}`
      }
      case 'SET_DISPLAY_SCALE':
        return `显示大小 ${action.payload.scale}×`
      case 'WAIT_NOTE':
        return `等待 ${formatDuration(action.payload.durationSec)}`
      case 'OBSERVE':
        return action.payload.text ? `观察 · ${action.payload.text}` : '观察'
      case 'DISCARD':
        return '丢弃'
      case 'LOAD_DEVICE':
        return '装入设备'
      case 'UNLOAD_DEVICE':
        return '取出设备'
      case 'START_DEVICE':
        return '启动设备'
      case 'STOP_DEVICE':
        return '停止设备'
      case 'SHAKE':
        return '震荡'
      case 'CENTRIFUGE':
        return '离心'
      case 'INCUBATE':
        return '孵育'
      case 'UNSUPPORTED':
        return '无法转换'
      default:
        return '操作'
    }
  }

  private paramUnit(key: string): string {
    if (key === 'rpm') return ' rpm'
    if (key === 'temp') return ' ℃'
    if (key === 'rcf') return ' ×g'
    if (key === 'minutes') return ' min'
    if (key === 'co2') return ' %'
    return ''
  }

  exportData(): string {
    this.archive = {
      ...this.archive,
      actions: this.actions,
      cursor: this.cursor,
      config: this.config,
      updatedAt: new Date().toISOString(),
    }
    return serializeArchive(this.archive)
  }

  importArchive(raw: unknown): StoreFeedback {
    const parsed = parseArchive(raw)
    if (parsed.archive) {
      this.setArchive(parsed.archive)
      return { ok: true, message: '导入成功', warnings: [] }
    }
    if (parsed.legacy) {
      const migrated = migrateV1ToV2(parsed.legacy, this.index)
      if (migrated.archive) {
        this.setArchive(migrated.archive)
        return {
          ok: true,
          message: migrated.warnings.length > 0 ? `导入成功；${migrated.warnings.join('；')}` : '导入成功（旧存档已迁移）',
          warnings: migrated.warnings,
        }
      }
      return { ok: false, message: migrated.errors.join('；') || '旧存档迁移失败', warnings: [] }
    }
    return { ok: false, message: parsed.errors.join('；') || '文件格式不正确', warnings: [] }
  }

  private setArchive(archive: ArchiveV2) {
    this.archive = archive
    this.actions = archive.actions
    this.cursor = archive.cursor
    this.config = archive.config
    this.opLog = []
    this.redoLog = []
    this.syncCustomIndex()
    this.revalidateRules()
    this.recompute()
  }

  /**
   * 加载规则：本地覆盖优先（BR-22、D-77），否则站点 rules.json；
   * 失败时保持空规则集并提示（BR-20）。
   */
  async loadRulesFromUrl(url = `${import.meta.env.BASE_URL}rules/rules.json`) {
    const local = loadLocalRuleSet()
    let ruleSet: RuleSet
    let errors: string[]
    let source: 'local' | 'file' | 'none'
    if (local) {
      const parsed = loadRuleSet(local)
      // 本地键结构已同构；loadRuleSet 再跑一遍校验，坏键回退文件
      if (parsed.errors.filter((e) => !e.startsWith('E-012')).length === 0 && parsed.ruleSet.rules.length >= 0) {
        ruleSet = local.rules ? { ...local, rules: parsed.ruleSet.rules } : parsed.ruleSet
        // 保留本地 version；结构错误则回退
        if (local.formatVersion === 1 && Array.isArray(local.rules)) {
          ruleSet = { ...local, rules: parsed.ruleSet.rules }
          errors = parsed.errors
          source = 'local'
        } else {
          ruleSet = parsed.ruleSet
          errors = parsed.errors
          source = 'file'
        }
      } else {
        const fileResult = await loadRuleSetFromUrl(url)
        ruleSet = fileResult.ruleSet
        errors = [...fileResult.errors, '本地规则集损坏，已回退站点规则文件']
        source = 'file'
      }
    } else {
      const fileResult = await loadRuleSetFromUrl(url)
      ruleSet = fileResult.ruleSet
      errors = fileResult.errors
      source = fileResult.errors.length > 0 && fileResult.ruleSet.ruleSetVersion === 'none' ? 'none' : 'file'
    }
    this.rawRuleSet = ruleSet
    this.ruleSource = source
    this.revalidateRules()
    const previousVersion = this.archive.ruleSetVersion
    const notices: string[] = [...errors]
    if (previousVersion !== 'none' && previousVersion !== ruleSet.ruleSetVersion) {
      notices.push(`存档使用的规则集版本是 ${previousVersion}，当前规则集是 ${ruleSet.ruleSetVersion}`)
    }
    if (notices.length > 0) this.pendingNotice = notices.join('；')
    this.recompute()
  }

  /** 当前生效的原始规则集（未按试剂表过滤前的 raw，供界面展示）。 */
  getRawRuleSet(): RuleSet {
    return { ...this.rawRuleSet, rules: [...this.rawRuleSet.rules] }
  }

  getRuleSource(): 'local' | 'file' | 'none' {
    return this.ruleSource
  }

  /**
   * 保存整份规则集到本地覆盖（US-55）。
   * 校验失败不写盘；成功则递增 local 版本并立即生效。
   */
  saveRuleSetFromEditor(rules: RuleDef[]): { ok: boolean; message: string; errors?: string[] } {
    const candidate = {
      formatVersion: 1 as const,
      ruleSetVersion: nextLocalRuleSetVersion(
        hasLocalRuleSet() ? (loadLocalRuleSet()?.ruleSetVersion ?? 'local-0') : 'local-0',
      ),
      rules,
    }
    const known = new Set<string>(this.index.reagents.keys())
    for (const reagent of this.archive.customReagents) known.add(reagent.id)
    const parsed = loadRuleSet(candidate, known)
    // 结构/试剂错误：不写盘
    const fatal = parsed.errors.filter((e) => !e.startsWith('E-012'))
    if (fatal.length > 0) {
      return { ok: false, message: '校验未通过，未保存', errors: parsed.errors }
    }
    const toSave: RuleSet = {
      formatVersion: 1,
      ruleSetVersion: candidate.ruleSetVersion,
      rules: parsed.ruleSet.rules,
    }
    saveLocalRuleSet(toSave)
    this.rawRuleSet = toSave
    this.ruleSource = 'local'
    this.revalidateRules()
    this.recompute()
    return { ok: true, message: `已保存 ${toSave.rules.length} 条规则（${toSave.ruleSetVersion}）` }
  }

  /** 恢复默认：清本地覆盖，重新加载站点 rules.json（US-65）。 */
  async restoreDefaultRules(): Promise<{ ok: boolean; message: string }> {
    clearLocalRuleSet()
    await this.loadRulesFromUrl()
    return { ok: true, message: this.ruleSource === 'local' ? '恢复失败，仍为本地规则' : '已恢复站点默认规则' }
  }

  /** 导出当前规则集 JSON 文本（US-65）。 */
  exportRulesJson(): string {
    return JSON.stringify(this.rawRuleSet, null, 2)
  }

  consumeNotice(): string | null {
    const notice = this.pendingNotice
    this.pendingNotice = null
    return notice
  }

  /** 测试用：替换存储实现后重新加载。 */
  replaceAdapter(adapter: StorageAdapter) {
    this.adapter = adapter
    const loaded = adapter.loadCurrent()
    this.setArchive(loaded.archive ?? createArchive({
      actions: [],
      config: { ...DEFAULT_CONFIG },
      contentPack: this.index.pack,
    }))
    this.pendingNotice = loaded.notice ?? null
  }
}

// 浏览器启动时先建空壳（defer），main.tsx 完成内容包 fetch/校验后调 useIndex。
export const labStore = new LabStore({ defer: true })

export function useLabState(): LabState {
  return useSyncExternalStore(labStore.subscribe, labStore.getSnapshot)
}
