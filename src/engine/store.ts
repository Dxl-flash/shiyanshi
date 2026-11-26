import { useSyncExternalStore } from 'react'
import type { ItemInstance, LabState, Snapshot } from '../types'
import { ITEM_MAP } from '../data/items'
import type { Action, Command, CommandResult, ContentPackIndex, DomainState, RuntimeConfig } from '../domain/types'
import { DEFAULT_CONFIG } from '../domain/types'
import { TRANSITIONAL_INDEX } from '../domain/transitionalPack'
import { executeCommand } from '../domain/commands'
import { replay } from '../domain/replay'
import { EMPTY_RULE_SET, loadRuleSetFromUrl, type RuleSet } from '../domain/rules'
import { legacyItemIdForDef, resolveLegacyItemId } from '../domain/contentPack'
import { createArchive, emptyArchive, parseArchive, serializeArchive, type ArchiveV2 } from '../domain/archive'
import { migrateV1ToV2 } from '../domain/migrate'
import { createLocalStorageAdapter, type StorageAdapter } from '../domain/storage'
import { deleteAction, restoreAction } from '../domain/steps'
import { formatVolume, mlToUl } from '../domain/units'

/**
 * 状态仓：把领域层的纯函数包成界面可订阅的 store。
 *
 * 旧界面的每个操作都从这里进入新命令入口；界面只读 viewState，
 * 不再直接改实例。
 */

const STEP_DURATION_MS = 2000

export interface StoreFeedback {
  ok: boolean
  message?: string
  warnings: string[]
}

function feedback(result: CommandResult): StoreFeedback {
  return {
    ok: result.ok,
    message: result.rejection?.message ?? (result.warnings.length > 0 ? result.warnings.join('；') : undefined),
    warnings: result.warnings,
  }
}

export class LabStore {
  private index: ContentPackIndex
  private adapter: StorageAdapter
  private archive: ArchiveV2
  private actions: Action[] = []
  private cursor = 0
  private config: RuntimeConfig = { ...DEFAULT_CONFIG }
  private ruleSet: RuleSet = EMPTY_RULE_SET
  private domainState: DomainState
  private viewState: LabState
  private listeners = new Set<() => void>()
  private pendingNotice: string | null = null

  constructor(options: { index?: ContentPackIndex; adapter?: StorageAdapter } = {}) {
    this.index = options.index ?? TRANSITIONAL_INDEX
    this.adapter = options.adapter ?? createLocalStorageAdapter({ index: this.index })
    const loaded = this.adapter.loadCurrent()
    this.archive = loaded.archive ?? emptyArchive(this.index.pack)
    if (loaded.notice) this.pendingNotice = loaded.notice

    this.actions = this.archive.actions
    this.cursor = this.archive.cursor
    this.config = this.archive.config
    if (this.archive.ruleSetVersion !== 'none') {
      this.ruleSet = { ...EMPTY_RULE_SET, ruleSetVersion: this.archive.ruleSetVersion }
    }
    this.domainState = replay(this.actions, this.cursor, this.index, this.config).state
    this.viewState = this.toViewState(this.domainState)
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
    this.adapter.saveCurrent(this.archive)
  }

  private recompute() {
    const result = replay(this.actions, this.cursor, this.index, this.config)
    this.domainState = result.state
    this.viewState = this.toViewState(this.domainState)
    this.syncArchive()
    this.notify()
  }

  private dispatch(command: Command): CommandResult {
    // 只把光标之前的动作交给命令层；撤销后又做新操作时，未来动作会被截断。
    const prefix = this.actions.slice(0, this.cursor)
    const prefixState = replay(prefix, prefix.length, this.index, this.config).state
    const result = executeCommand(prefixState, command, this.index, this.ruleSet)
    if (!result.ok) {
      this.pendingNotice = result.rejection?.message ?? '操作被拒绝'
      return result
    }
    this.actions = result.state.actions
    this.cursor = this.actions.length
    this.domainState = result.state
    this.viewState = this.toViewState(result.state)
    this.syncArchive()
    this.notify()
    return result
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
    if (this.cursor === 0) return
    this.cursor -= 1
    this.recompute()
  }

  redo() {
    if (this.cursor >= this.actions.length) return
    this.cursor += 1
    this.recompute()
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
    this.recompute()
  }

  /** 删除/恢复步骤只改标记；时间线菜单在第 3 步接上（BR-15）。 */
  deleteStep(id: string) {
    this.actions = deleteAction(this.actions, id)
    this.recompute()
  }

  restoreStep(id: string) {
    this.actions = restoreAction(this.actions, id)
    this.recompute()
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

  instancesAt(step: number): ItemInstance[] {
    const state = replay(this.actions, step, this.index, this.config).state
    return state.instances.map((instance) => this.toViewInstance(instance))
  }

  stateAt(step: number): LabState {
    const state = replay(this.actions, step, this.index, this.config).state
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
      case 'WAIT_NOTE':
        return `等待 ${action.payload.durationSec} 秒`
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
    this.recompute()
  }

  /** 从站点 rules/rules.json 读取规则；失败时保持空规则集并提示（BR-20）。 */
  async loadRulesFromUrl(url = '/rules/rules.json') {
    const result = await loadRuleSetFromUrl(url)
    const previousVersion = this.archive.ruleSetVersion
    this.ruleSet = result.ruleSet
    if (result.errors.length > 0) this.pendingNotice = result.errors.join('；')
    if (previousVersion !== 'none' && previousVersion !== result.ruleSet.ruleSetVersion) {
      this.pendingNotice = `存档使用的规则集版本是 ${previousVersion}，当前规则集是 ${result.ruleSet.ruleSetVersion}`
    }
    this.recompute()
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

export const labStore = new LabStore()

export function useLabState(): LabState {
  return useSyncExternalStore(labStore.subscribe, labStore.getSnapshot)
}
