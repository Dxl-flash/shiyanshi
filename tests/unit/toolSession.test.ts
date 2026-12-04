import { describe, expect, it } from 'vitest'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import {
  activePipette,
  aspirate,
  cancelGesture,
  createSession,
  currentHeld,
  discardSerological,
  discardSyringe,
  discardTip,
  dispensed,
  finishPour,
  pickPourSource,
  selectPipette,
  selectTool,
  setRange,
  setToolVolume,
  takeFilter,
  takeSerological,
  takeSyringe,
  takeTip,
  updatePour,
  type Session,
} from '../../src/interaction/toolSession'

const mark = { solutionKey: 'lb-broth:1.000', solutionLabel: 'LB培养基', solutionColor: '#d9c98a' }
const otherMark = { solutionKey: 'ampicillin:1.000', solutionLabel: '氨苄', solutionColor: '#e6cf9f' }

const source = {
  sourceKind: 'container' as const,
  sourceUid: 'src-1',
  contents: [{ reagentId: 'lb-broth', volumeUl: 5000 }],
  availableUl: 5000,
  mark,
}

const otherSource = {
  ...source,
  sourceUid: 'src-2',
  contents: [{ reagentId: 'ampicillin', volumeUl: 5000 }],
  mark: otherMark,
}

function pipetteReady(): Session {
  return takeTip(selectTool(createSession(index), 'pipette'))
}

describe('移液枪会话（TC-UNIT-SINGLE-001～005）', () => {
  it('装枪头 → 吸液 → 排液 → 同一种溶液可以继续吸', () => {
    let session = pipetteReady()
    expect(activePipette(session).tip).toBe('new')
    expect(activePipette(session).rangeUl).toBe(1000)

    session = aspirate(session, source)
    expect(currentHeld(session)?.volumeUl).toBe(1000)
    expect(activePipette(session).tip).toBe('new')

    session = dispensed(session, 600)
    expect(currentHeld(session)?.volumeUl).toBe(400)
    expect(activePipette(session).tip).toBe('inUse')

    session = dispensed(session, 400)
    expect(currentHeld(session)).toBeNull()
    expect(activePipette(session).tip).toBe('inUse')
    expect(activePipette(session).mark?.solutionLabel).toBe('LB培养基')

    const again = aspirate(session, source)
    expect(currentHeld(again)?.volumeUl).toBe(1000)
    expect(again.message).toBe('')
  })

  it('吸过一种溶液后，换另一种溶液必须更换枪头', () => {
    const used = dispensed(aspirate(pipetteReady(), source), 1000)
    const blocked = aspirate(used, otherSource)
    expect(currentHeld(blocked)).toBeNull()
    expect(blocked.message).toContain('其他溶液')

    const newTip = takeTip(used)
    expect(activePipette(newTip).tip).toBe('new')
    expect(activePipette(newTip).mark).toBeNull()
    const allowed = aspirate(newTip, otherSource)
    expect(currentHeld(allowed)?.volumeUl).toBe(1000)
  })

  it('源不足时取剩余量并提示', () => {
    const session = aspirate(pipetteReady(), { ...source, availableUl: 300 })
    expect(currentHeld(session)?.volumeUl).toBe(300)
    expect(session.message).toContain('源液不足')
  })

  it('Esc 取消把液体回滚，枪头保留', () => {
    const held = aspirate(pipetteReady(), source)
    const cancelled = cancelGesture(held)
    expect(currentHeld(cancelled)).toBeNull()
    expect(activePipette(cancelled).tip).toBe('new')
    expect(cancelled.tool).toBe('select')
  })

  it('枪头里有液体时不能换枪头或退枪头', () => {
    const session = aspirate(pipetteReady(), source)
    expect(takeTip(session).message).toContain('请先排空')
    expect(discardTip(session).message).toContain('请先排空')
  })

  it('退枪头后可以装新的', () => {
    let session = dispensed(aspirate(pipetteReady(), source), 1000)
    session = discardTip(session)
    expect(activePipette(session).tip).toBe('none')
    session = takeTip(session)
    expect(activePipette(session).tip).toBe('new')
  })

  it('量程钳制到当前枪的范围', () => {
    let session = selectTool(createSession(index), 'pipette')
    session = selectPipette(session, 'pipette-p20')
    session = setRange(session, 9999, index)
    expect(activePipette(session).rangeUl).toBe(20)
    session = setRange(session, 0, index)
    expect(activePipette(session).rangeUl).toBe(2)
  })
})

describe('移液管、注射器、滤器（TC-UNIT-SINGLE-006～007）', () => {
  it('移液管可继续吸同一种溶液，换另一种溶液必须取新管', () => {
    let session = takeSerological(selectTool(createSession(index), 'serological'), index)
    session = setToolVolume(session, 2500, index)
    session = aspirate(session, source)
    expect(currentHeld(session)?.volumeUl).toBe(2500)
    session = dispensed(session, 2500)
    expect(session.serological.state).toBe('inUse')

    const same = aspirate(session, source)
    expect(currentHeld(same)?.volumeUl).toBe(2500)

    const blocked = aspirate(dispensed(same, 2500), otherSource)
    expect(currentHeld(blocked)).toBeNull()
    expect(blocked.message).toContain('其他溶液')

    const fresh = takeSerological(session, index)
    expect(fresh.serological.state).toBe('new')
    expect(fresh.serological.mark).toBeNull()
  })

  it('注射器装滤器后，两者都标记已使用', () => {
    let session = takeSyringe(selectTool(createSession(index), 'syringe'), index)
    session = takeFilter(session)
    expect(session.syringe.filter).toBe('new')
    session = setToolVolume(session, 3000, index)
    session = aspirate(session, source)
    session = dispensed(session, 3000)
    expect(session.syringe.state).toBe('used')
    expect(session.syringe.filter).toBe('used')
  })
})

describe('移液管与注射器弃去（spec 5.4 流程 D；US-60 回选择；D-83 带液一键弃去）', () => {
  it('带液时纯函数层仍拦截（上层会先排空再调用），排空后弃去回「选择」', () => {
    let session = takeSerological(selectTool(createSession(index), 'serological'), index)
    session = aspirate(session, source)
    // 带液直接调纯函数：拦截、工具不变（防线；正常路径由 App 先排入弃去区，D-83）。
    expect(discardSerological(session).serological.state).toBe('new')
    expect(discardSerological(session).tool).toBe('serological')
    expect(discardSerological(session).message).toContain('还有液体')
    // 上层先排空（dispensed 到弃去区后 held 为空）：可以弃去，回选择工具（US-60）。
    session = dispensed(session, 1000)
    expect(session.serological.held).toBeNull()
    const discarded = discardSerological(session)
    expect(discarded.serological.state).toBe('none')
    expect(discarded.serological.mark).toBeNull()
    expect(discarded.tool).toBe('select')
    expect(discarded.message).toContain('已弃去')
  })

  it('注射器弃去时滤器一并弃去并回「选择」', () => {
    let session = takeSyringe(selectTool(createSession(index), 'syringe'), index)
    session = takeFilter(session)
    session = aspirate(session, source)
    session = dispensed(session, 1000)
    const discarded = discardSyringe(session)
    expect(discarded.syringe.state).toBe('none')
    expect(discarded.syringe.filter).toBe('none')
    expect(discarded.syringe.held).toBeNull()
    expect(discarded.tool).toBe('select')
  })
})

describe('倾倒与工具切换', () => {
  it('倾倒累计体积在松手时取出', () => {
    let session = selectTool(createSession(index), 'pour')
    session = pickPourSource(session, 'src-1')
    session = updatePour(session, 3500)
    const finished = finishPour(session)
    expect(finished.volumeUl).toBe(3500)
    expect(finished.session.pourSourceUid).toBeNull()
  })

  it('切换工具会取消未提交的吸液', () => {
    const held = aspirate(pipetteReady(), source)
    const switched = selectTool(held, 'open')
    expect(currentHeld(switched)).toBeNull()
    expect(activePipette(switched).tip).toBe('new')
  })
})
