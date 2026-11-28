import { describe, expect, it } from 'vitest'
import type { Command, DomainState } from '../../src/domain/types'
import { DEFAULT_CONFIG } from '../../src/domain/types'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { executeCommand } from '../../src/domain/commands'
import { replay } from '../../src/domain/replay'
import { applyRuleSet, loadRuleSet, loadRuleSetFromUrl, type RuleSet } from '../../src/domain/rules'
import {
  clearAllEffects,
  colorChangeState,
  startEffect,
} from '../../src/canvas/effects'
import { LabStore } from '../../src/engine/store'
import { createMemoryAdapter } from '../../src/domain/storage'

// —— 工具 ——
// 注意：flask-250 初始为开盖（initialSealState=open），加液前不要误关。

function empty(): DomainState {
  return replay([], 0, index, { ...DEFAULT_CONFIG }).state
}

function run(state: DomainState, command: Command, ruleSet: RuleSet): DomainState {
  const result = executeCommand(state, command, index, ruleSet)
  if (!result.ok) throw new Error(result.rejection?.message ?? '命令失败')
  return result.state
}

function place(state: DomainState, itemId: string, x = 40, y = 40): { state: DomainState; uid: string } {
  const result = executeCommand(state, { type: 'PLACE', itemId, x, y }, index)
  if (!result.ok || result.action?.type !== 'PLACE') throw new Error('放置失败')
  return { state: result.state, uid: result.action.targetUid }
}

function toggle(state: DomainState, uid: string, ruleSet: RuleSet): DomainState {
  return run(state, { type: 'TOGGLE_SEAL', uid }, ruleSet)
}

function addStock(
  state: DomainState,
  targetUid: string,
  reagentId: string,
  volumeUl: number,
  ruleSet: RuleSet,
): DomainState {
  return run(state, {
    type: 'ADD_LIQUID',
    targetUid,
    sourceKind: 'stock',
    reagentId,
    volumeUl,
    toolId: 'legacy-panel',
    freshTool: false,
  }, ruleSet)
}

function loadRules(raw: unknown): RuleSet {
  const result = loadRuleSet(raw)
  const fatal = result.errors.some((e) => /^E-00[123]/.test(e))
  if (fatal) throw new Error(result.errors.join('；'))
  return result.ruleSet
}

/** TC-RULE-001 假想规则：加入甲（ampicillin）且目标含乙（lb-broth）→ 变红。 */
const RULE_A_INTO_B = loadRules({
  formatVersion: 1,
  ruleSetVersion: 'test-1',
  rules: [
    {
      id: 'demo-a-into-b',
      name: '甲加入含乙的液体',
      trigger: {
        operation: 'addLiquid',
        added: { kind: 'reagent', reagentId: 'ampicillin' },
        target: { allOf: ['lb-broth'] },
      },
      effects: [
        { type: 'colorChange', color: '#d64545', durationSec: 0 },
        { type: 'text', text: '甲与乙接触', durationSec: 4 },
      ],
    },
  ],
})

function setupFlaskWithB(ruleSet: RuleSet = RULE_A_INTO_B): { state: DomainState; flask: string } {
  clearAllEffects()
  let state = empty()
  const placed = place(state, 'flask-250')
  state = placed.state
  state = addStock(state, placed.uid, 'lb-broth', 10_000, ruleSet)
  return { state, flask: placed.uid }
}

// —— TC-RULE-001 / 002 ——

describe('TC-RULE-001/002 条件触发', () => {
  it('001 向含乙容器加入甲：触发一次、变红、时间线标注规则名', () => {
    const { state, flask } = setupFlaskWithB()
    expect(state.instances.find((i) => i.uid === flask)!.contents.map((p) => p.reagentId)).toContain('lb-broth')

    const result = executeCommand(state, {
      type: 'ADD_LIQUID',
      targetUid: flask,
      sourceKind: 'stock',
      reagentId: 'ampicillin',
      volumeUl: 1000,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index, RULE_A_INTO_B)
    expect(result.ok).toBe(true)
    expect(result.action?.matchedRuleIds).toEqual(['demo-a-into-b'])
    expect(result.visualEffects?.some((e) => e.spec.type === 'colorChange')).toBe(true)
    const colorFx = result.visualEffects!.find((e) => e.spec.type === 'colorChange')!
    expect(colorFx.spec.color).toBe('#d64545')
    expect(result.state.instances.find((i) => i.uid === flask)!.contents.map((p) => p.reagentId)).toContain('ampicillin')
  })

  it('002 向不含乙的容器加入甲：不触发，行为与无规则一致', () => {
    clearAllEffects()
    let state = empty()
    const placed = place(state, 'flask-250')
    state = placed.state

    const cmd: Command = {
      type: 'ADD_LIQUID',
      targetUid: placed.uid,
      sourceKind: 'stock',
      reagentId: 'ampicillin',
      volumeUl: 1000,
      toolId: 'legacy-panel',
      freshTool: false,
    }
    const withRules = executeCommand(state, cmd, index, RULE_A_INTO_B)
    const withoutRules = executeCommand(state, cmd, index)

    expect(withRules.ok && withoutRules.ok).toBe(true)
    expect(withRules.action?.matchedRuleIds).toEqual([])
    expect(withRules.visualEffects).toEqual([])
    expect(withRules.state.instances.find((i) => i.uid === placed.uid)!.volumeUl)
      .toBe(withoutRules.state.instances.find((i) => i.uid === placed.uid)!.volumeUl)
  })
})

// —— TC-RULE-003 ——

describe('TC-RULE-003 空规则表', () => {
  it('规则表为空时跑完整流程，不多出表现和成分', () => {
    clearAllEffects()
    const emptyRules = loadRules({ formatVersion: 1, ruleSetVersion: 'e', rules: [] })
    let state = empty()
    const placed = place(state, 'flask-250', 40, 40)
    state = placed.state
    state = addStock(state, placed.uid, 'lb-broth', 5000, emptyRules)
    const inst = state.instances.find((i) => i.uid === placed.uid)!
    expect(inst.contents).toHaveLength(1)
    expect(inst.contents[0].reagentId).toBe('lb-broth')
    expect(state.actions.every((a) => a.matchedRuleIds.length === 0)).toBe(true)
  })
})

// —— TC-RULE-004 ——

describe('TC-RULE-004 按成分匹配', () => {
  const mixtureRule = loadRules({
    formatVersion: 1,
    ruleSetVersion: 'test-mix',
    rules: [
      {
        id: 'mix-ab-into-c',
        name: '含甲乙混合物加入丙',
        trigger: {
          operation: 'pour',
          added: { kind: 'mixture', allOf: ['lb-broth', 'ampicillin'] },
          target: { allOf: ['pbs'] },
        },
        effects: [{ type: 'text', text: '混合物命中', durationSec: 1 }],
      },
      {
        id: 'only-a',
        name: '只写加入甲',
        trigger: {
          operation: 'pour',
          added: { kind: 'reagent', reagentId: 'lb-broth' },
          target: { allOf: ['pbs'] },
        },
        effects: [{ type: 'text', text: '单试剂命中', durationSec: 1 }],
      },
    ],
  })

  it('加入含甲乙的混合物到含丙容器：混合物规则触发，只写甲的不触发', () => {
    clearAllEffects()
    let state = empty()
    const src = place(state, 'flask-250', 40, 40)
    state = src.state
    const dst = place(state, 'flask-250', 200, 40)
    state = dst.state
    state = addStock(state, src.uid, 'lb-broth', 5000, mixtureRule)
    state = addStock(state, src.uid, 'ampicillin', 5000, mixtureRule)
    state = addStock(state, dst.uid, 'pbs', 10_000, mixtureRule)

    const result = executeCommand(state, {
      type: 'POUR',
      targetUid: dst.uid,
      sourceUid: src.uid,
      volumeUl: 5000,
    }, index, mixtureRule)
    expect(result.ok).toBe(true)
    expect(result.action?.matchedRuleIds).toEqual(['mix-ab-into-c'])
    expect(result.visualEffects?.some((e) => e.spec.type === 'text' && e.spec.text === '混合物命中')).toBe(true)
  })
})

// —— TC-RULE-005 ——

describe('TC-RULE-005 依次加入（转染）', () => {
  const transfection = loadRules({
    formatVersion: 1,
    ruleSetVersion: 'test-tx',
    rules: [
      {
        id: 'tx-1',
        name: '质粒复合物加入细胞',
        trigger: {
          operation: 'pour',
          added: { kind: 'mixture', allOf: ['lb-broth', 'pbs'] },
          target: { allOf: ['dmem'] },
        },
        effects: [{ type: 'noChange' }, { type: 'text', text: '质粒复合物已加入细胞', durationSec: 4 }],
      },
      {
        id: 'tx-2',
        name: '加入转染试剂',
        trigger: {
          operation: 'addLiquid',
          added: { kind: 'reagent', reagentId: 'trypsin' },
          target: { allOf: ['dmem', 'lb-broth'] },
        },
        effects: [{ type: 'noChange' }, { type: 'text', text: '加入转染试剂', durationSec: 4 }],
      },
    ],
  })

  function setup(): { state: DomainState; dish: string; mix: string } {
    clearAllEffects()
    let state = empty()
    const dish = place(state, 'dish-90', 40, 40)
    state = dish.state
    const mixTube = place(state, 'tube-15', 200, 40)
    state = mixTube.state
    // 检查初始封口
    const dishInst = state.instances.find((i) => i.uid === dish.uid)!
    if (dishInst.sealState === 'closed') state = toggle(state, dish.uid, transfection)
    const mixInst = state.instances.find((i) => i.uid === mixTube.uid)!
    if (mixInst.sealState === 'closed') state = toggle(state, mixTube.uid, transfection)

    state = addStock(state, dish.uid, 'dmem', 2000, transfection)
    state = addStock(state, mixTube.uid, 'lb-broth', 1000, transfection)
    state = addStock(state, mixTube.uid, 'pbs', 1000, transfection)
    return { state, dish: dish.uid, mix: mixTube.uid }
  }

  it('先加复合物再加转染试剂：第一步 tx-1、第二步 tx-2', () => {
    const { state, dish, mix } = setup()
    const step1 = executeCommand(state, {
      type: 'POUR', targetUid: dish, sourceUid: mix, volumeUl: 1000,
    }, index, transfection)
    expect(step1.ok).toBe(true)
    expect(step1.action?.matchedRuleIds).toEqual(['tx-1'])

    const step2 = executeCommand(step1.state, {
      type: 'ADD_LIQUID',
      targetUid: dish,
      sourceKind: 'stock',
      reagentId: 'trypsin',
      volumeUl: 500,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index, transfection)
    expect(step2.ok).toBe(true)
    expect(step2.action?.matchedRuleIds).toEqual(['tx-2'])
  })

  it('顺序颠倒：第二条规则不触发', () => {
    const { state, dish } = setup()
    const first = executeCommand(state, {
      type: 'ADD_LIQUID',
      targetUid: dish,
      sourceKind: 'stock',
      reagentId: 'trypsin',
      volumeUl: 500,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index, transfection)
    expect(first.ok).toBe(true)
    expect(first.action?.matchedRuleIds).toEqual([])
  })
})

// —— TC-RULE-006 ——

describe('TC-RULE-006 无变化 + 文字', () => {
  it('触发后除加液本身外无额外变化、出文字、可标注', () => {
    const rules = loadRules({
      formatVersion: 1,
      ruleSetVersion: 't6',
      rules: [{
        id: 'silent',
        name: '静默提示',
        trigger: {
          operation: 'addLiquid',
          added: { kind: 'reagent', reagentId: 'water' },
          target: { allOf: [] },
        },
        effects: [{ type: 'noChange' }, { type: 'text', text: '加入水', durationSec: 4 }],
      }],
    })
    clearAllEffects()
    let state = empty()
    const p = place(state, 'flask-250', 40, 40)
    state = p.state

    const result = executeCommand(state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'water',
      volumeUl: 1000,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index, rules)

    expect(result.action?.matchedRuleIds).toEqual(['silent'])
    expect(result.visualEffects?.map((e) => e.spec.type)).toEqual(['text'])
    const after = result.state.instances.find((i) => i.uid === p.uid)!
    expect(after.contents).toHaveLength(1)
    expect(after.contents[0].reagentId).toBe('water')
  })
})

// —— TC-RULE-007 ——

describe('TC-RULE-007 变色', () => {
  it('按指定色和秒数渐变（durationSec>0 时 progress 随时间推进）', () => {
    clearAllEffects()
    const rules = loadRules({
      formatVersion: 1,
      ruleSetVersion: 't7',
      rules: [{
        id: 'fade',
        name: '渐变',
        trigger: { operation: 'open', target: { allOf: [] } },
        effects: [{ type: 'colorChange', color: '#00FF00', durationSec: 2 }],
      }],
    })
    let state = empty()
    const p = place(state, 'flask-250', 40, 40)
    state = p.state
    // 初始 open → 先关再开，产生 OPEN 动作
    state = toggle(state, p.uid, rules) // CLOSE
    const result = executeCommand(state, { type: 'TOGGLE_SEAL', uid: p.uid }, index, rules) // OPEN
    expect(result.ok).toBe(true)
    expect(result.visualEffects).toHaveLength(1)
    const spec = result.visualEffects![0].spec
    expect(spec.type).toBe('colorChange')
    expect(spec.color).toBe('#00FF00')
    expect(spec.durationSec).toBe(2)

    clearAllEffects()
    startEffect(p.uid, spec, 0)
    const early = colorChangeState(p.uid, 500)
    const late = colorChangeState(p.uid, 1500)
    expect(early).not.toBeNull()
    expect(late).not.toBeNull()
    expect(late!.progress).toBeGreaterThan(early!.progress)
    expect(late!.color).toBe('#00FF00')
    clearAllEffects()
  })
})

// —— TC-RULE-008 ——

describe('TC-RULE-008 bubbles/mist/precipitate/turbidity', () => {
  it('四种表现都能被收集且参数合法', () => {
    const rules = loadRules({
      formatVersion: 1,
      ruleSetVersion: 't8',
      rules: [{
        id: 'four',
        name: '四种表现',
        trigger: { operation: 'open', target: { allOf: [] } },
        effects: [
          { type: 'bubbles', intensity: 'medium', durationSec: 3 },
          { type: 'mist', color: '#AABBCC', intensity: 'high', durationSec: 2 },
          { type: 'precipitate', color: '#334455', amount: 'low', durationSec: 1 },
          { type: 'turbidity', level: 'heavy', durationSec: 2 },
        ],
      }],
    })
    let state = empty()
    const p = place(state, 'flask-250', 40, 40)
    state = p.state
    state = toggle(state, p.uid, rules) // CLOSE
    const result = executeCommand(state, { type: 'TOGGLE_SEAL', uid: p.uid }, index, rules) // OPEN
    expect(result.ok).toBe(true)
    const types = result.visualEffects?.map((e) => e.spec.type)
    expect(types).toEqual(['bubbles', 'mist', 'precipitate', 'turbidity'])
    const bubbles = result.visualEffects!.find((e) => e.spec.type === 'bubbles')!
    expect(bubbles.spec.intensity).toBe('medium')
    expect(bubbles.spec.durationSec).toBe(3)
  })
})

// —— TC-RULE-009 ——

describe('TC-RULE-009 液面升降', () => {
  it('正增量上升、超容量停在满、负增量下降', () => {
    const upRules = loadRules({
      formatVersion: 1,
      ruleSetVersion: 't9',
      rules: [{
        id: 'vol',
        name: '体积表现',
        trigger: { operation: 'open', target: { allOf: [] } },
        effects: [{ type: 'volumeChange', deltaUl: 999_999_999, durationSec: 0 }],
      }],
    })
    let state = empty()
    const p = place(state, 'flask-250', 40, 40)
    state = p.state
    state = addStock(state, p.uid, 'lb-broth', 1000, upRules)
    state = toggle(state, p.uid, upRules) // CLOSE
    const result = executeCommand(state, { type: 'TOGGLE_SEAL', uid: p.uid }, index, upRules) // OPEN
    expect(result.ok).toBe(true)
    const cap = index.containers.get('flask-250')!.capacityUl
    expect(result.state.instances.find((i) => i.uid === p.uid)!.volumeUl).toBe(cap)

    const downRules = loadRules({
      formatVersion: 1,
      ruleSetVersion: 't9b',
      rules: [{
        id: 'vol-down',
        name: '下降',
        trigger: { operation: 'open', target: { allOf: [] } },
        effects: [{ type: 'volumeChange', deltaUl: -500, durationSec: 0 }],
      }],
    })
    const down = executeCommand(state, { type: 'TOGGLE_SEAL', uid: p.uid }, index, downRules)
    expect(down.ok).toBe(true)
    expect(down.state.instances.find((i) => i.uid === p.uid)!.volumeUl).toBe(500)
  })
})

// —— TC-RULE-010 ——

describe('TC-RULE-010 成分增减', () => {
  it('addComponent 增加成分，consumeComponent 移除，重放一致', () => {
    const rules = loadRules({
      formatVersion: 1,
      ruleSetVersion: 't10',
      rules: [{
        id: 'swap',
        name: '换成分',
        trigger: { operation: 'open', target: { allOf: [] } },
        effects: [
          { type: 'addComponent', name: '产物X', color: '#123456', volumeUl: 200 },
          { type: 'consumeComponent', reagentId: 'lb-broth' },
        ],
      }],
    })
    clearAllEffects()
    let state = empty()
    const p = place(state, 'flask-250', 40, 40)
    state = p.state
    state = addStock(state, p.uid, 'lb-broth', 5000, rules)
    state = toggle(state, p.uid, rules) // CLOSE
    const result = executeCommand(state, { type: 'TOGGLE_SEAL', uid: p.uid }, index, rules) // OPEN
    expect(result.ok).toBe(true)
    const inst = result.state.instances.find((i) => i.uid === p.uid)!
    expect(inst.contents.map((c) => c.reagentId)).toContain('swap#0')
    expect(inst.contents.map((c) => c.reagentId)).not.toContain('lb-broth')

    const replayed = replay(result.state.actions, result.state.actions.length, index, { ...DEFAULT_CONFIG }, rules)
    const inst2 = replayed.state.instances.find((i) => i.uid === p.uid)!
    expect(inst2.contents.map((c) => c.reagentId)).toEqual(inst.contents.map((c) => c.reagentId))
    expect(inst2.volumeUl).toBe(inst.volumeUl)
  })
})

// —— TC-RULE-011 ——

describe('TC-RULE-011 同一步多规则', () => {
  it('按顺序执行；同类表现后者覆盖；两次重放一致', () => {
    const rules = loadRules({
      formatVersion: 1,
      ruleSetVersion: 't11',
      rules: [
        {
          id: 'first',
          name: '先红',
          trigger: { operation: 'open', target: { allOf: [] } },
          effects: [{ type: 'colorChange', color: '#FF0000', durationSec: 0 }],
        },
        {
          id: 'second',
          name: '后蓝',
          trigger: { operation: 'open', target: { allOf: [] } },
          effects: [{ type: 'colorChange', color: '#0000FF', durationSec: 0 }],
        },
      ],
    })
    let state = empty()
    const p = place(state, 'flask-250', 40, 40)
    state = p.state
    state = toggle(state, p.uid, rules) // CLOSE
    const result = executeCommand(state, { type: 'TOGGLE_SEAL', uid: p.uid }, index, rules) // OPEN
    expect(result.ok).toBe(true)
    expect(result.action?.matchedRuleIds).toEqual(['first', 'second'])

    clearAllEffects()
    for (const e of result.visualEffects!) startEffect(e.uid, e.spec, 0)
    expect(colorChangeState(p.uid, 0)!.color).toBe('#0000FF')

    const r1 = replay(result.state.actions, 99, index, { ...DEFAULT_CONFIG }, rules)
    const r2 = replay(result.state.actions, 99, index, { ...DEFAULT_CONFIG }, rules)
    expect(r1.state.instances).toEqual(r2.state.instances)
    expect(r1.visualEffects.map((e) => e.spec)).toEqual(r2.visualEffects.map((e) => e.spec))
    clearAllEffects()
  })
})

// —— TC-RULE-012 ——

describe('TC-RULE-012 错误隔离', () => {
  it('单条格式非法/引用不存在：跳过该条，其余正常', () => {
    const result = loadRuleSet({
      formatVersion: 1,
      ruleSetVersion: 't12',
      rules: [
        {
          id: 'bad-op',
          name: '坏操作',
          trigger: { operation: 'teleport', target: {} },
          effects: [{ type: 'noChange' }],
        },
        {
          id: 'bad-effect',
          name: '坏表现',
          trigger: { operation: 'open', target: {} },
          effects: [{ type: 'colorChange', color: 'not-a-color' }],
        },
        {
          id: 'unknown-effect',
          name: '未知表现',
          trigger: { operation: 'open', target: {} },
          effects: [{ type: 'rainbow' }],
        },
        {
          id: 'bad-reagent',
          name: '坏引用',
          trigger: {
            operation: 'addLiquid',
            added: { kind: 'reagent', reagentId: 'ghost-reagent' },
            target: {},
          },
          effects: [{ type: 'noChange' }],
        },
        {
          id: 'good',
          name: '好规则',
          trigger: { operation: 'open', target: {} },
          effects: [{ type: 'noChange' }],
        },
      ],
    }, new Set(['lb-broth']))

    expect(result.ruleSet.rules.map((r) => r.id)).toEqual(['good'])
    expect(result.errors.some((e) => e.startsWith('E-006') && e.includes('bad-op'))).toBe(true)
    expect(result.errors.some((e) => e.startsWith('E-011') && e.includes('bad-effect'))).toBe(true)
    expect(result.errors.some((e) => e.startsWith('E-010') && e.includes('unknown-effect'))).toBe(true)
    expect(result.errors.some((e) => e.startsWith('E-009') && e.includes('bad-reagent'))).toBe(true)
  })
})

// —— TC-RULE-013 ——

describe('TC-RULE-013 规则文件缺失', () => {
  it('整个文件失败 → 空规则集', async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async () => { throw new Error('network down') }) as typeof fetch
    try {
      const result = await loadRuleSetFromUrl('/rules/rules.json')
      expect(result.ruleSet.rules).toEqual([])
      expect(result.ruleSet.ruleSetVersion).toBe('none')
      expect(result.errors.length).toBeGreaterThan(0)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

// —— TC-RULE-014 ——

describe('TC-RULE-014 版本与回放', () => {
  it('规则集版本写入存档；撤销/重做/删除中间步后结果与重新执行一致', () => {
    clearAllEffects()
    const store = new LabStore({
      index,
      adapter: createMemoryAdapter(index, () => '2026-11-29T10:00:00+08:00'),
    })

    const rules = RULE_A_INTO_B
    ;(store as unknown as { rawRuleSet: RuleSet; ruleSet: RuleSet }).rawRuleSet = rules
    ;(store as unknown as { ruleSet: RuleSet }).ruleSet = rules

    const flask = store.place('flask-250', 100, 100)
    const addB = store.add(flask, 'lb-broth', 10)
    expect(addB.ok).toBe(true)
    const addA = store.add(flask, 'ampicillin', 1)
    expect(addA.ok).toBe(true)

    const steps = store.timelineSteps()
    const last = steps[steps.length - 1]
    expect(last.matchedRuleIds).toContain('demo-a-into-b')
    expect(last.matchedRuleNames).toContain('甲加入含乙的液体')

    const archive = (store as unknown as { archive: { ruleSetVersion: string } }).archive
    expect(archive.ruleSetVersion).toBe('archive-ver-1'.replace('archive-ver-1', rules.ruleSetVersion))
    expect(archive.ruleSetVersion).toBe('test-1')

    const volAfter = store.getSnapshot().instances.find((i) => i.uid === flask)!.volumeUl
    store.undo()
    const volUndo = store.getSnapshot().instances.find((i) => i.uid === flask)!.volumeUl
    expect(volUndo).toBeLessThan(volAfter)
    store.redo()
    expect(store.getSnapshot().instances.find((i) => i.uid === flask)!.volumeUl).toBe(volAfter)

    const lbStep = store.getAllActions().find((a) => (
      a.type === 'ADD_LIQUID' && a.payload.reagentId === 'lb-broth'
    ))
    expect(lbStep).toBeDefined()
    store.deleteStep(lbStep!.id)
    const afterDelete = store.timelineSteps()
    expect(afterDelete[afterDelete.length - 1].matchedRuleIds).not.toContain('demo-a-into-b')

    store.restoreStep(lbStep!.id)
    const afterRestore = store.timelineSteps()
    expect(afterRestore[afterRestore.length - 1].matchedRuleIds).toContain('demo-a-into-b')
    clearAllEffects()
  })
})

// —— applyRuleSet 回放路径 ——

describe('applyRuleSet 回放路径', () => {
  it('preState 用于匹配、postState 用于写表现', () => {
    const rules = RULE_A_INTO_B
    let state = empty()
    const p = place(state, 'flask-250', 40, 40)
    state = p.state
    state = addStock(state, p.uid, 'lb-broth', 1000, rules)

    const preState = state
    // 用空规则集执行加液，避免 finish 提前应用规则
    const noRules: RuleSet = { formatVersion: 1, ruleSetVersion: 'none', rules: [] }
    const postState = addStock(state, p.uid, 'ampicillin', 100, noRules)
    const action = postState.actions[postState.actions.length - 1]
    const ruled = applyRuleSet(action, postState, index, rules, preState)
    expect(ruled.matchedRuleIds).toEqual(['demo-a-into-b'])
    expect(ruled.visualEffects.some((e) => e.spec.type === 'colorChange')).toBe(true)
  })
})

// —— store 视觉表现重建 ——

describe('store 视觉表现重建', () => {
  it('触发后 colorChange 可查；删除前一步后消失', () => {
    clearAllEffects()
    const store = new LabStore({
      index,
      adapter: createMemoryAdapter(index, () => '2026-11-29T11:00:00+08:00'),
    })
    const rules = RULE_A_INTO_B
    ;(store as unknown as { rawRuleSet: RuleSet; ruleSet: RuleSet }).rawRuleSet = rules
    ;(store as unknown as { ruleSet: RuleSet }).ruleSet = rules

    const flask = store.place('flask-250', 100, 100)
    store.add(flask, 'lb-broth', 10)
    store.add(flask, 'ampicillin', 1)

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const color = colorChangeState(flask, now)
    expect(color).not.toBeNull()
    expect(color!.color).toBe('#d64545')

    const lbStep = store.getAllActions().find((a) => (
      a.type === 'ADD_LIQUID' && a.payload.reagentId === 'lb-broth'
    ))!
    store.deleteStep(lbStep.id)
    const now2 = typeof performance !== 'undefined' ? performance.now() : Date.now()
    expect(colorChangeState(flask, now2)).toBeNull()
    clearAllEffects()
  })
})
