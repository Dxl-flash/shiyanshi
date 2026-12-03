import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ItemLibrary } from '../../src/components/ItemLibrary'
import { labStore } from '../../src/engine/store'
import { ITEM_MAP } from '../../src/data/items'

/** TC-API-CUSTOM-001/002/003 的 UI 部分：编辑器入口、保存出现、内置无删除入口。 */

function renderLibrary() {
  return render(
    <ItemLibrary
      onDragStartItem={() => {}}
      onDragEndItem={() => {}}
      onQuickAdd={() => {}}
    />,
  )
}

describe('试剂编辑器（TC-API-CUSTOM-001/003）', () => {
  it('新建试剂：填写名称、颜色、瓶装量并保存 → 器材库出现且颜色一致（CUSTOM-001）', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.click(screen.getByRole('button', { name: '＋试剂' }))
    await user.type(screen.getByLabelText('名称'), '台盼蓝指示剂')
    const color = screen.getByLabelText('颜色') as HTMLInputElement
    fireEvent.change(color, { target: { value: '#0066cc' } })
    await user.clear(screen.getByLabelText('瓶装量（mL）'))
    await user.type(screen.getByLabelText('瓶装量（mL）'), '250')
    await user.click(screen.getByRole('button', { name: '保存' }))

    // 器材库出现该试剂；瓶身与液体颜色同源（ITEM_MAP）
    expect(screen.getByText('台盼蓝指示剂')).toBeInTheDocument()
    const custom = labStore.customReagents().find((item) => item.name === '台盼蓝指示剂')
    expect(custom).toBeDefined()
    expect(custom!.bottleVolumeUl).toBe(250_000)
    expect(ITEM_MAP[custom!.id].color).toBe('#0066cc')
  })

  it('v1.1：内置与自定义试剂均显示删除入口（US-56）；自定义另有编辑', () => {
    labStore.saveCustomReagent({
      name: `一次性试剂-${Date.now().toString(36)}`,
      color: '#336699',
      appearance: 'clear',
      bottleVolumeUl: 100_000,
    })
    renderLibrary()

    const builtinCard = screen.getByText('LB培养基').closest('.item-card')!
    expect(builtinCard.querySelector('button[title="删除"]')).not.toBeNull()
    expect(builtinCard.querySelector('button[title="编辑"]')).toBeNull()

    const customName = labStore.customReagents().at(-1)!.name
    const customCard = screen.getByText(customName).closest('.item-card')!
    expect(customCard.querySelector('button[title="删除"]')).not.toBeNull()
    expect(customCard.querySelector('button[title="编辑"]')).not.toBeNull()
  })

  it('编辑已有自定义试剂：改名保存后列表更新（CUSTOM-002 UI）', async () => {
    const user = userEvent.setup()
    const saved = labStore.saveCustomReagent({
      name: `待改名-${Date.now().toString(36)}`,
      color: '#445566',
      appearance: 'clear',
      bottleVolumeUl: 100_000,
    })
    expect(saved.ok).toBe(true)
    const id = labStore.customReagents().at(-1)!.id

    const { unmount } = render(
      <ItemLibrary onDragStartItem={() => {}} onDragEndItem={() => {}} onQuickAdd={() => {}} />,
    )
    const card = screen.getByText(labStore.customReagents().at(-1)!.name).closest('.item-card')!
    await user.click(card.querySelector('button[title="编辑"]')!)

    const nameInput = screen.getByLabelText('名称') as HTMLInputElement
    await user.clear(nameInput)
    await user.type(nameInput, '改名成功')
    await user.click(screen.getByRole('button', { name: '保存' }))

    expect(screen.getByText('改名成功')).toBeInTheDocument()
    expect(labStore.customReagents().find((item) => item.id === id)?.name).toBe('改名成功')
    unmount()
  })
})
