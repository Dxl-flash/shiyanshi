import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ItemGlyph, ItemLibrary } from '../../src/components/ItemLibrary'
import { labStore } from '../../src/engine/store'
import type { ItemCategory } from '../../src/types'

function glyphSvg(category: ItemCategory, visual?: string): string {
  const { container, unmount } = render(<ItemGlyph category={category} visual={visual} />)
  const html = container.querySelector('svg')?.outerHTML ?? ''
  unmount()
  return html
}

describe('器材库组件', () => {
  it('切换设备分类后只显示设备', async () => {
    const user = userEvent.setup()
    render(
      <ItemLibrary
        onDragStartItem={() => {}}
        onDragEndItem={() => {}}
        onQuickAdd={() => {}}
      />,
    )

    expect(screen.getByText('器材库')).toBeInTheDocument()
    expect(screen.getByText('LB培养基')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '设备' }))

    expect(screen.getByText('摇床')).toBeInTheDocument()
    expect(screen.queryByText('LB培养基')).not.toBeInTheDocument()
  })

  it('培养皿、离心管、摇瓶在库列表中图标互不相同', () => {
    render(
      <ItemLibrary
        onDragStartItem={() => {}}
        onDragEndItem={() => {}}
        onQuickAdd={() => {}}
      />,
    )

    const cardGlyph = (name: string) => {
      const card = screen.getByText(name, { selector: '.item-name' }).closest('.item-card')
      return card?.querySelector('svg')?.outerHTML ?? ''
    }

    const dish = cardGlyph('培养皿')
    const tube = cardGlyph('离心管')
    const flask = cardGlyph('摇瓶')

    expect(dish).not.toBe('')
    expect(tube).not.toBe('')
    expect(flask).not.toBe('')
    expect(dish).not.toBe(tube)
    expect(dish).not.toBe(flask)
    expect(tube).not.toBe(flask)
  })

  it('试剂卡片显示规则 id（内置与自建均可见）', () => {
    labStore.saveCustomReagent({
      name: `带 id 的试剂-${Date.now().toString(36)}`,
      color: '#3a6ea5',
      appearance: 'clear',
      bottleVolumeUl: 100_000,
    })
    const custom = labStore.customReagents().at(-1)!
    render(
      <ItemLibrary
        onDragStartItem={() => {}}
        onDragEndItem={() => {}}
        onQuickAdd={() => {}}
      />,
    )

    expect(screen.getByText('id: lb-broth')).toBeInTheDocument()
    expect(screen.getByText(`id: ${custom.id}`)).toBeInTheDocument()
    expect(screen.getByLabelText('复制 id lb-broth')).toBeInTheDocument()
    expect(screen.getByLabelText(`复制 id ${custom.id}`)).toBeInTheDocument()
  })

  it('试剂显示试剂瓶图标，与摇瓶不同', () => {
    render(
      <ItemLibrary
        onDragStartItem={() => {}}
        onDragEndItem={() => {}}
        onQuickAdd={() => {}}
      />,
    )

    const cardGlyph = (name: string) => {
      const card = screen.getByText(name, { selector: '.item-name' }).closest('.item-card')
      return card?.querySelector('svg')?.outerHTML ?? ''
    }

    const reagent = cardGlyph('LB培养基')
    const flask = cardGlyph('摇瓶')

    expect(reagent).not.toBe('')
    expect(reagent).not.toBe(flask)
  })
})

describe('ItemGlyph 按外观绘制', () => {
  it('培养皿、离心管、摇瓶三者图标互不相同', () => {
    const dish = glyphSvg('consumable', 'dish')
    const tube = glyphSvg('consumable', 'tube')
    const flask = glyphSvg('consumable', 'flask')

    expect(dish).not.toBe('')
    expect(tube).not.toBe('')
    expect(flask).not.toBe('')
    expect(dish).not.toBe(tube)
    expect(dish).not.toBe(flask)
    expect(tube).not.toBe(flask)
    // 培养皿为俯视双圆，离心管/摇瓶不含 circle
    expect(dish).toContain('<circle')
    expect(tube).not.toContain('<circle')
    expect(flask).not.toContain('<circle')
  })

  it('未知外观回落到类别图标', () => {
    const unknownConsumable = glyphSvg('consumable', 'not-a-visual')
    const fallbackConsumable = glyphSvg('consumable')

    expect(unknownConsumable).not.toBe('')
    expect(unknownConsumable).toBe(fallbackConsumable)
    expect(unknownConsumable).not.toBe(glyphSvg('consumable', 'dish'))
  })

  it('试剂瓶 visual 显示试剂瓶，试剂类别回落也是试剂瓶', () => {
    const bottle = glyphSvg('reagent', 'bottle')
    const reagentFallback = glyphSvg('reagent')

    expect(bottle).not.toBe('')
    expect(bottle).toBe(reagentFallback)
    expect(bottle).not.toBe(glyphSvg('reagent', 'flask'))
  })
})
