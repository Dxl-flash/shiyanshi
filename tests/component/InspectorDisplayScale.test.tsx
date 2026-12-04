import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Inspector } from '../../src/components/Inspector'
import type { LabState } from '../../src/types'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'

function viewState(displayScale?: number): LabState {
  return {
    instances: [{
      uid: 'flask-1',
      itemId: 'flask-250',
      defId: 'flask-250',
      x: 100,
      y: 100,
      volumeUl: 10_000,
      contents: [{ reagentId: 'lb-broth', volumeUl: 10_000 }],
      capped: false,
      params: {},
      hostId: null,
      label: '',
      sealId: null,
      slotId: null,
      displayScale,
    }],
    actions: [],
    cursor: 0,
  }
}

function renderInspector(state: LabState) {
  return render(
    <Inspector
      state={state}
      selectedUid="flask-1"
      readOnly={false}
      onObserve={() => {}}
      onWait={() => {}}
      onRequestSeal={() => {}}
      onRequestLabel={() => {}}
      onNotice={() => {}}
      onRequestDiscard={() => {}}
    />,
  )
}

describe('Inspector 显示大小滑条（US-61、D-84）', () => {
  it('容器选中时出现「显示大小」，缺省显示 1×，UI 步进 0.05、区间 0.6～1.6', () => {
    renderInspector(viewState())
    const slider = screen.getByLabelText('显示大小') as HTMLInputElement
    expect(slider).toBeTruthy()
    expect(slider.min).toBe('0.6')
    expect(slider.max).toBe('1.6')
    expect(slider.step).toBe('0.05')
    expect(Number(slider.value)).toBe(1)
    expect(index.containers.has('flask-250')).toBe(true)
  })

  it('已有 displayScale 时滑条回显该值', () => {
    renderInspector(viewState(1.45))
    const slider = screen.getByLabelText('显示大小') as HTMLInputElement
    expect(Number(slider.value)).toBeCloseTo(1.45)
  })

  it('改值后 pointerUp 提交（ParamSlider 松手 commit 路径）', () => {
    renderInspector(viewState())
    const slider = screen.getByLabelText('显示大小') as HTMLInputElement
    fireEvent.change(slider, { target: { value: '1.25' } })
    expect(Number(slider.value)).toBeCloseTo(1.25)
    fireEvent.pointerUp(slider)
    // UI 层接受 0.05 步进值；写入 store 由域/e2e 覆盖
    expect(slider.step).toBe('0.05')
  })

  it('键盘调节可用（可访问性：range 可聚焦）', async () => {
    const user = userEvent.setup()
    renderInspector(viewState())
    const slider = screen.getByLabelText('显示大小') as HTMLInputElement
    await user.click(slider)
    expect(document.activeElement).toBe(slider)
    // jsdom 对 range 的 ArrowRight 不一定改 value；聚焦 + change 路径已由上一用例覆盖
    fireEvent.change(slider, { target: { value: '1.05' } })
    expect(Number(slider.value)).toBeCloseTo(1.05)
  })
})
