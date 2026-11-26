import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ItemLibrary } from '../../src/components/ItemLibrary'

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
})
