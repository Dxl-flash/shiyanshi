import type { ContentPackIndex, ContentPart, ToolDef } from '../domain/types'

/**
 * 工具会话（spec 6.3）：只存在于内存，不进历史，也不写入存档。
 *
 * 装枪头、调量程、吸液、退枪头都不单独成步；只有排液/倾倒提交时才产生动作。
 * 这个模块是纯函数，界面和测试共用同一套阶段规则。
 */

export type ToolId = 'select' | 'pipette' | 'serological' | 'syringe' | 'pour' | 'open' | 'label' | 'discard'
export type ToolState = 'none' | 'new' | 'inUse' | 'used'

export interface HeldLiquid {
  sourceKind: 'stock' | 'container'
  sourceUid?: string
  reagentId?: string
  contents: ContentPart[]
  volumeUl: number
  /** 这次吸液是否由全新工具/枪头完成；同一次吸液分多次排液时保持不变。 */
  freshIntake: boolean
}

export interface LiquidMark {
  solutionKey: string
  solutionLabel: string
  solutionColor: string
}

export interface PipetteSlot {
  id: string
  tip: ToolState
  rangeUl: number
  held: HeldLiquid | null
  /** 枪头吸过的溶液（D-73）；全新枪头为空。 */
  mark: LiquidMark | null
}

export interface Session {
  tool: ToolId
  activePipetteId: string
  pipettes: Record<string, PipetteSlot>
  serological: { state: ToolState; volumeUl: number; held: HeldLiquid | null; mark: LiquidMark | null }
  syringe: { state: ToolState; volumeUl: number; held: HeldLiquid | null; filter: ToolState }
  pourSourceUid: string | null
  pourVolumeUl: number
  message: string
}

export interface AspirateInput {
  sourceKind: 'stock' | 'container'
  sourceUid?: string
  reagentId?: string
  contents: ContentPart[]
  availableUl: number
  mark: LiquidMark
}

/** 溶液的成分签名：同一试剂或相同比例的混合物视为同一种溶液（D-73）。 */
export function solutionSignature(contents: ContentPart[]): string {
  const total = contents.reduce((sum, part) => sum + Math.max(0, part.volumeUl), 0)
  if (total <= EPS) return ''
  return contents
    .filter((part) => part.volumeUl > EPS)
    .map((part) => `${part.reagentId}:${(part.volumeUl / total).toFixed(3)}`)
    .sort()
    .join('|')
}

/** 液体体积阈值；上层带余液一键弃去（D-83）与本模块拦截条件共用。 */
export const EPS = 0.001

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function toolDef(index: ContentPackIndex, id: string): ToolDef | undefined {
  return index.tools.get(id)
}

export function pipetteIds(index: ContentPackIndex): string[] {
  return [...index.tools.values()]
    .filter((tool) => tool.kind === 'pipette')
    .map((tool) => tool.id)
}

export function createSession(index: ContentPackIndex): Session {
  const ids = pipetteIds(index)
  const preferred = ids.includes('pipette-p1000') ? 'pipette-p1000' : ids[0] ?? 'pipette-p1000'
  const pipettes: Record<string, PipetteSlot> = {}
  for (const id of ids.length > 0 ? ids : [preferred]) {
    const def = toolDef(index, id)
    pipettes[id] = { id, tip: 'none', rangeUl: def?.rangeUl[1] ?? 1000, held: null, mark: null }
  }
  const serological = toolDef(index, 'serological-pipette')
  const syringe = toolDef(index, 'syringe')
  return {
    tool: 'select',
    activePipetteId: preferred,
    pipettes,
    serological: { state: 'none', volumeUl: serological?.defaultUl ?? 1000, held: null, mark: null },
    syringe: { state: 'none', volumeUl: syringe?.defaultUl ?? 1000, held: null, filter: 'none' },
    pourSourceUid: null,
    pourVolumeUl: 0,
    message: '',
  }
}

export function activePipette(session: Session): PipetteSlot {
  return session.pipettes[session.activePipetteId]
}

export function toolLabel(tool: ToolId): string {
  const labels: Record<ToolId, string> = {
    select: '选择',
    pipette: '移液枪',
    serological: '移液管',
    syringe: '注射器',
    pour: '倾倒',
    open: '开盖',
    label: '标签',
    discard: '弃去',
  }
  return labels[tool]
}

/** 切换工具会取消未提交的手势（液体回滚），但保留已经装好的枪头/工具。 */
export function selectTool(session: Session, tool: ToolId): Session {
  const cleared: Session = {
    ...session,
    tool,
    message: '',
    pourSourceUid: null,
    pourVolumeUl: 0,
    pipettes: Object.fromEntries(
      Object.entries(session.pipettes).map(([id, slot]) => [id, { ...slot, held: null }]),
    ),
    serological: { ...session.serological, held: null },
    syringe: { ...session.syringe, held: null },
  }
  return cleared
}

export function selectPipette(session: Session, id: string): Session {
  if (!session.pipettes[id]) return { ...session, message: '没有这支移液枪' }
  if (activePipette(session).held) return { ...session, message: '枪头里还有液体，请先排空' }
  return { ...session, activePipetteId: id, message: '' }
}

export function takeTip(session: Session): Session {
  const current = activePipette(session)
  if (current.held) return { ...session, message: '枪头里还有液体，请先排空' }
  if (current.tip === 'new') return { ...session, message: '已经装有新枪头' }
  return {
    ...session,
    pipettes: {
      ...session.pipettes,
      [session.activePipetteId]: { ...current, tip: 'new', mark: null },
    },
    message: '已装上新枪头',
  }
}

export function discardTip(session: Session): Session {
  const current = activePipette(session)
  if (current.held && current.held.volumeUl > EPS) {
    return { ...session, message: '枪头里还有液体，请先排空或排入弃去区' }
  }
  return {
    ...session,
    pipettes: {
      ...session.pipettes,
      [session.activePipetteId]: { ...current, tip: 'none', held: null, mark: null },
    },
    message: '枪头已弃去',
  }
}

/** 弃去移液管（点弃去区，spec 5.4 流程 D；US-60：回「选择」，底部取用点不消失）。 */
export function discardSerological(session: Session): Session {
  if (session.serological.held && session.serological.held.volumeUl > EPS) {
    return { ...session, message: '移液管里还有液体，请先排空或排入弃去区' }
  }
  return {
    ...session,
    tool: 'select',
    serological: { ...session.serological, state: 'none', held: null, mark: null },
    message: '移液管已弃去',
  }
}

/** 弃去注射器（连同滤器，spec 5.4 流程 D；US-60：回「选择」）。 */
export function discardSyringe(session: Session): Session {
  if (session.syringe.held && session.syringe.held.volumeUl > EPS) {
    return { ...session, message: '注射器里还有液体，请先排空或排入弃去区' }
  }
  return {
    ...session,
    tool: 'select',
    syringe: { ...session.syringe, state: 'none', held: null, filter: 'none' },
    message: '注射器已弃去',
  }
}

export function setRange(session: Session, valueUl: number, index: ContentPackIndex): Session {
  const def = toolDef(index, session.activePipetteId)
  if (!def) return session
  const rangeUl = clamp(Math.round(valueUl), def.rangeUl[0], def.rangeUl[1])
  return {
    ...session,
    pipettes: {
      ...session.pipettes,
      [session.activePipetteId]: { ...activePipette(session), rangeUl },
    },
    message: '',
  }
}

export function takeSerological(session: Session, index: ContentPackIndex): Session {
  if (session.serological.held) return { ...session, message: '移液管里还有液体，请先排空' }
  const def = toolDef(index, 'serological-pipette')
  return {
    ...session,
    serological: {
      state: 'new',
      volumeUl: clamp(session.serological.volumeUl, def?.rangeUl[0] ?? 100, def?.rangeUl[1] ?? 10000),
      held: null,
      mark: null,
    },
    message: '已取一支新移液管',
  }
}

export function takeSyringe(session: Session, index: ContentPackIndex): Session {
  if (session.syringe.held) return { ...session, message: '注射器里还有液体，请先排空' }
  const def = toolDef(index, 'syringe')
  return {
    ...session,
    syringe: {
      state: 'new',
      volumeUl: clamp(session.syringe.volumeUl, def?.rangeUl[0] ?? 1000, def?.rangeUl[1] ?? 10000),
      held: null,
      filter: 'none',
    },
    message: '已取一支新注射器',
  }
}

export function takeFilter(session: Session): Session {
  if (session.syringe.state === 'none') return { ...session, message: '请先取一支注射器' }
  if (session.syringe.filter === 'new') return { ...session, message: '已经装好滤器' }
  return { ...session, syringe: { ...session.syringe, filter: 'new' }, message: '已装上针头式滤器' }
}

export function setToolVolume(session: Session, valueUl: number, index: ContentPackIndex): Session {
  if (session.tool === 'serological') {
    const def = toolDef(index, 'serological-pipette')
    return {
      ...session,
      serological: {
        ...session.serological,
        volumeUl: clamp(valueUl, def?.rangeUl[0] ?? 100, def?.rangeUl[1] ?? 10000),
      },
      message: '',
    }
  }
  if (session.tool === 'syringe') {
    const def = toolDef(index, 'syringe')
    return {
      ...session,
      syringe: {
        ...session.syringe,
        volumeUl: clamp(valueUl, def?.rangeUl[0] ?? 1000, def?.rangeUl[1] ?? 10000),
      },
      message: '',
    }
  }
  return session
}

export function currentHeld(session: Session): HeldLiquid | null {
  if (session.tool === 'pipette') return activePipette(session).held
  if (session.tool === 'serological') return session.serological.held
  if (session.tool === 'syringe') return session.syringe.held
  return null
}

/** 当前枪头/移液管记录的溶液；全新工具为空。 */
export function currentMark(session: Session): LiquidMark | null {
  if (session.tool === 'pipette') return activePipette(session).mark
  if (session.tool === 'serological') return session.serological.mark
  return null
}

/** 本次排液是否由全新工具/枪头完成（写入 freshTool）。 */
export function isFreshTool(session: Session): boolean {
  if (session.tool === 'pipette') return activePipette(session).tip === 'new'
  if (session.tool === 'serological') return session.serological.state === 'new'
  if (session.tool === 'syringe') return session.syringe.state === 'new'
  return false
}

export function canAspirate(session: Session): boolean {
  if (session.tool === 'pipette') {
    const slot = activePipette(session)
    return (slot.tip === 'new' || slot.tip === 'inUse') && !slot.held
  }
  if (session.tool === 'serological') {
    return (session.serological.state === 'new' || session.serological.state === 'inUse') && !session.serological.held
  }
  if (session.tool === 'syringe') return session.syringe.state === 'new' && !session.syringe.held
  return false
}

export function requestedUl(session: Session): number {
  if (session.tool === 'pipette') return activePipette(session).rangeUl
  if (session.tool === 'serological') return session.serological.volumeUl
  if (session.tool === 'syringe') return session.syringe.volumeUl
  return 0
}

export function aspirate(session: Session, input: AspirateInput): Session {
  if (!canAspirate(session)) {
    const held = currentHeld(session)
    const state = session.tool === 'pipette'
      ? activePipette(session).tip
      : session.tool === 'serological'
        ? session.serological.state
        : session.syringe.state
    if (held) return { ...session, message: '工具里还有液体，请先排空' }
    if (state === 'used') return { ...session, message: '工具已使用，请更换' }
    return { ...session, message: '请先装枪头或取新的工具' }
  }

  const currentMark = session.tool === 'pipette'
    ? activePipette(session).mark
    : session.tool === 'serological' ? session.serological.mark : null
  if (currentMark && currentMark.solutionKey !== input.mark.solutionKey) {
    return { ...session, message: '吸过其他溶液，请更换工具' }
  }

  const requested = requestedUl(session)
  const actual = Math.min(requested, Math.max(0, input.availableUl))
  if (actual <= EPS) return { ...session, message: '源容器没有液体' }
  const held: HeldLiquid = {
    sourceKind: input.sourceKind,
    sourceUid: input.sourceUid,
    reagentId: input.reagentId,
    contents: input.contents.map((part) => ({ ...part })),
    volumeUl: actual,
    freshIntake: isFreshTool(session),
  }
  const message = actual < requested - EPS ? '源液不足，已取剩余量' : ''
  if (session.tool === 'pipette') {
    return {
      ...session,
      pipettes: {
        ...session.pipettes,
        [session.activePipetteId]: { ...activePipette(session), held, mark: input.mark },
      },
      message,
    }
  }
  if (session.tool === 'serological') {
    return { ...session, serological: { ...session.serological, held, mark: input.mark }, message }
  }
  if (session.tool === 'syringe') {
    return { ...session, syringe: { ...session.syringe, held }, message }
  }
  return session
}

/** 排液成功后扣减工具里的余量。枪头/移液管进入「使用中」并记住溶液；注射器进入「已使用」。 */
export function dispensed(session: Session, actualUl: number): Session {
  const left = Math.max(0, (currentHeld(session)?.volumeUl ?? 0) - actualUl)
  const held = left > EPS ? { ...currentHeld(session)!, volumeUl: left } : null
  const message = left > EPS ? '工具里还有余液，可继续排到别的容器或弃去区' : ''
  if (session.tool === 'pipette') {
    return {
      ...session,
      pipettes: {
        ...session.pipettes,
        [session.activePipetteId]: { ...activePipette(session), tip: 'inUse', held },
      },
      message,
    }
  }
  if (session.tool === 'serological') {
    return { ...session, serological: { ...session.serological, state: 'inUse', held }, message }
  }
  if (session.tool === 'syringe') {
    return { ...session, syringe: { ...session.syringe, state: 'used', filter: session.syringe.filter === 'new' ? 'used' : session.syringe.filter, held }, message }
  }
  return session
}

export function pickPourSource(session: Session, uid: string): Session {
  return { ...session, pourSourceUid: uid, pourVolumeUl: 0, message: '' }
}

export function updatePour(session: Session, volumeUl: number): Session {
  return { ...session, pourVolumeUl: Math.max(0, volumeUl) }
}

export function finishPour(session: Session): { session: Session; volumeUl: number } {
  return {
    session: { ...session, pourSourceUid: null, pourVolumeUl: 0 },
    volumeUl: session.pourVolumeUl,
  }
}

/** Esc：放弃未提交的手势并回到选择工具，保留已装好的枪头和工具。 */
export function cancelGesture(session: Session): Session {
  return selectTool(session, 'select')
}
