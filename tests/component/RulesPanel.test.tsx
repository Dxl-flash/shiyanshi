import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { RulesPanel } from '../../src/components/RulesPanel'
import { labStore } from '../../src/engine/store'
import type { RuleDef } from '../../src/domain/rules'

const LOCAL_RULES_KEY = 'biolab-rules-user-v1'

function renderPanel() {
  return render(<RulesPanel onClose={() => {}} />)
}

function savedRules(): RuleDef[] {
  const raw = localStorage.getItem(LOCAL_RULES_KEY)
  return raw ? (JSON.parse(raw) as { rules: RuleDef[] }).rules : []
}

beforeEach(() => {
  labStore.saveRuleSetFromEditor([])
})

describe('规则编辑器（v1.1 试剂 id 可见性 + 加入物两种语义）', () => {
  it('试剂下拉显示「名称（id）」，支持无匹配时手动输入', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('button', { name: '＋ 新建规则' }))

    const input = screen.getByLabelText('加入的试剂，搜索')
    await user.click(input)
    await user.type(input, 'pbs')
    expect(screen.getByRole('option', { name: 'PBS 缓冲液（pbs）' })).toBeInTheDocument()

    await user.clear(input)
    await user.click(input)
    await user.type(input, 'zzz-not-a-reagent')
    expect(screen.getByRole('option', { name: /使用自定义 id「zzz-not-a-reagent」/ })).toBeInTheDocument()
  })

  it('「恰好只有这一种试剂」序列化为 kind=reagent；预览含操作前目标', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('button', { name: '＋ 新建规则' }))
    await user.type(screen.getByLabelText('名称'), '恰好规则')

    expect(screen.getByRole('radio', { name: /恰好只有这一种试剂/ })).toBeChecked()
    expect(screen.getByText('操作前，目标容器已含（全部）')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('恰好只有')

    const targetInput = screen.getByLabelText('操作前目标已含，搜索')
    await user.type(targetInput, 'pbs{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('操作前已含 PBS 缓冲液（pbs）')

    await user.click(screen.getByRole('button', { name: '保存' }))
    const rules = savedRules()
    expect(rules).toHaveLength(1)
    expect(rules[0].trigger.added).toEqual({ kind: 'reagent', reagentId: 'lb-broth' })
    expect(rules[0].trigger.target).toEqual({ allOf: ['pbs'] })
  })

  it('「至少含以下全部组分」序列化为 kind=mixture（多选）', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('button', { name: '＋ 新建规则' }))
    await user.type(screen.getByLabelText('名称'), '至少含规则')

    await user.click(screen.getByRole('radio', { name: /至少含以下全部组分/ }))
    expect(screen.getByText(/源里可以多出其他成分/)).toBeInTheDocument()

    const mixInput = screen.getByLabelText('加入物至少含组分，搜索')
    await user.type(mixInput, 'pbs{Enter}')
    await user.type(mixInput, 'water{Enter}')
    expect(screen.getAllByText('无菌蒸馏水（water）')[0]).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '保存' }))
    const rules = savedRules()
    expect(rules).toHaveLength(1)
    expect(rules[0].trigger.added).toEqual({ kind: 'mixture', allOf: ['pbs', 'water'] })
  })

  it('编辑旧规则时 anyOf / noneOf / everAdded 原样保留', async () => {
    labStore.saveRuleSetFromEditor([{
      id: 'legacy-adv',
      name: '旧规则',
      enabled: true,
      trigger: {
        operation: 'addLiquid',
        added: { kind: 'reagent', reagentId: 'lb-broth' },
        target: {
          allOf: ['pbs'],
          anyOf: ['water'],
          noneOf: ['ampicillin'],
          everAdded: ['dmem'],
        },
      },
      effects: [{ type: 'colorChange', color: '#d64545', durationSec: 2 }],
    }])

    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('button', { name: '编辑' }))

    // 高级字段在折叠区可见（名称（id））
    await user.click(screen.getByText(/高级目标条件/))
    expect(screen.getByText('无菌蒸馏水（water）')).toBeInTheDocument()
    expect(screen.getByText('氨苄青霉素（ampicillin）')).toBeInTheDocument()
    expect(screen.getByText('DMEM 完全培养基（dmem）')).toBeInTheDocument()

    const nameInput = screen.getByLabelText('名称')
    await user.clear(nameInput)
    await user.type(nameInput, '旧规则改名')
    await user.click(screen.getByRole('button', { name: '保存' }))

    const rules = savedRules()
    expect(rules).toHaveLength(1)
    expect(rules[0].name).toBe('旧规则改名')
    expect(rules[0].trigger.target).toEqual({
      allOf: ['pbs'],
      anyOf: ['water'],
      noneOf: ['ampicillin'],
      everAdded: ['dmem'],
    })
  })
})