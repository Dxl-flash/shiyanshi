import { fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LabCanvas } from '../../src/components/LabCanvas'
import type { ItemInstance, LabState } from '../../src/types'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import {
  createSession,
  pickPourSource,
  selectTool,
  type Session,
} from '../../src/interaction/toolSession'

/** 倾倒交互（弹框输体积）：点目标弹输入框；确认提交；Esc/取消清源；无长按慢倒。 */

function flask(uid: string, x: number, volumeUl: number): ItemInstance {
  return {
    uid,
    itemId: 'flask-250',
    defId: 'flask-250',
    x,
    y: 150,
    volumeUl,
    contents: volumeUl > 0 ? [{ reagentId: 'lb-broth', volumeUl }] : [],
    capped: false,
    params: {},
    hostId: null,
    label: '',
    sealId: null,
    slotId: null,
  }
}

function viewState(): LabState {
  return {
    instances: [flask('src', 200, 10_000), flask('dst', 450, 0)],
    actions: [],
    cursor: 0,
  }
}

function pourSession(withSource: boolean): Session {
  let session = selectTool(createSession(index), 'pour')
  if (withSource) session = pickPourSource(session, 'src')
  return session
}

interface Harness {
  canvas: HTMLCanvasElement
  onPour: ReturnType<typeof vi.fn>
  onNotice: ReturnType<typeof vi.fn>
  onSession: ReturnType<typeof vi.fn>
  onPickPour: ReturnType<typeof vi.fn>
}

function mount(withSource: boolean): Harness {
  const onPour = vi.fn().mockReturnValue(true)
  const onNotice = vi.fn()
  const onSession = vi.fn()
  const onPickPour = vi.fn()
  const noop = vi.fn()
  const utils = render(
    <LabCanvas
      state={viewState()}
      index={index}
      session={pourSession(withSource)}
      selectedUid={null}
      readOnly={false}
      onSelect={noop}
      onDropItem={noop}
      onMoveItem={noop}
      onLoadDevice={noop}
      onUnloadDevice={noop}
      onAspirate={noop}
      onDispense={noop}
      onDispenseWaste={noop}
      onDiscardTool={noop}
      onDock={noop}
      onPickPour={onPickPour}
      onPour={onPour}
      onRequestSeal={noop}
      onRequestLabel={noop}
      onRequestDiscard={noop}
      onItemContextMenu={noop}
      onSession={onSession}
      onRange={noop}
      onVolume={noop}
      onNotice={onNotice}
      onPointer={noop}
      externalDragItem={null}
      canvasRef={{ current: null }}
      playheadTime={0}
    />,
  )
  const canvas = utils.container.querySelector('canvas')!
  return { canvas, onPour, onNotice, onSession, onPickPour }
}

/** 容器中心（与 e2e CENTER[flask-250] 同源：37,48）。 */
const DST = { clientX: 487, clientY: 198 }
const BLANK = { clientX: 700, clientY: 400 }

describe('倾倒交互（点源 → 点目标 → 弹框输体积）', () => {
  let now = 0
  let nowSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    now = 1_000
    nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
    // jsdom 无 2D canvas：渲染循环拿到 null 即跳过绘制，手势逻辑不受影响。
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })

  afterEach(() => {
    nowSpy.mockRestore()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('点目标：弹出体积输入框，不直接提交 POUR', () => {
    const { canvas, onPour } = mount(true)

    fireEvent.mouseDown(canvas, DST)

    expect(onPour).not.toHaveBeenCalled()
    const dialog = document.querySelector('.pour-dialog')
    expect(dialog).toBeTruthy()
    expect(dialog!.getAttribute('aria-label')).toBe('倾倒体积')
    // 预填可倒最大量（源 10 mL / 目标空 → 10 mL）
    const input = dialog!.querySelector('input') as HTMLInputElement
    expect(input.value).toBe('10')
  })

  it('点目标弹框出现时切回「选择」：倾倒光标与拿起高亮消失', () => {
    const { canvas, onSession } = mount(true)

    fireEvent.mouseDown(canvas, DST)

    const last = onSession.mock.calls.at(-1)?.[0] as Session
    expect(last.tool).toBe('select')
    expect(last.pourSourceUid).toBeNull()
    // 弹框仍在，供输入体积
    expect(document.querySelector('.pour-dialog')).toBeTruthy()
  })

  it('确认：按输入体积提交并清源', () => {
    const { canvas, onPour, onSession } = mount(true)

    fireEvent.mouseDown(canvas, DST)
    const input = document.querySelector('.pour-dialog input') as HTMLInputElement
    fireEvent.change(input, { target: { value: '5' } })
    fireEvent.click(document.querySelector('.pour-dialog .btn.primary')!)

    expect(onPour).toHaveBeenCalledWith('src', 'dst', 5_000)
    expect(document.querySelector('.pour-dialog')).toBeNull()
    const last = onSession.mock.calls.at(-1)?.[0] as Session
    expect(last.tool).toBe('select')
    expect(last.pourSourceUid).toBeNull()
    // 确认后有短暂源→目标连线（约 2 秒后由定时器清除，e2e 覆盖消失时刻）
    const wrap = document.querySelector('.canvas-wrap')!
    expect(wrap.getAttribute('data-pour-trace')).toBe('src>dst')
  })

  it('超量输入：不提交，弹框显示错误', () => {
    const { canvas, onPour } = mount(true)

    fireEvent.mouseDown(canvas, DST)
    const input = document.querySelector('.pour-dialog input') as HTMLInputElement
    fireEvent.change(input, { target: { value: '999' } })
    fireEvent.click(document.querySelector('.pour-dialog .btn.primary')!)

    expect(onPour).not.toHaveBeenCalled()
    expect(document.querySelector('.pour-dialog')).toBeTruthy()
    expect(document.querySelector('.hint-message')?.textContent).toContain('最多可倒')
  })

  it('Esc 取消：不提交、清源、提示已取消', () => {
    const { canvas, onPour, onNotice, onSession } = mount(true)

    fireEvent.mouseDown(canvas, DST)
    expect(document.querySelector('.pour-dialog')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })

    expect(onPour).not.toHaveBeenCalled()
    expect(onNotice).toHaveBeenCalledWith('已取消倾倒')
    expect(document.querySelector('.pour-dialog')).toBeNull()
    const last = onSession.mock.calls.at(-1)?.[0] as Session
    expect(last.tool).toBe('select')
    expect(last.pourSourceUid).toBeNull()
  })

  it('取消按钮：同 Esc（清源 + 提示）', () => {
    const { canvas, onPour, onNotice, onSession } = mount(true)

    fireEvent.mouseDown(canvas, DST)
    fireEvent.click(document.querySelector('.pour-dialog .btn.ghost')!)

    expect(onPour).not.toHaveBeenCalled()
    expect(onNotice).toHaveBeenCalledWith('已取消倾倒')
    const last = onSession.mock.calls.at(-1)?.[0] as Session
    expect(last.tool).toBe('select')
    expect(last.pourSourceUid).toBeNull()
  })

  it('已选源后点空白：提示点击容器，源保留', () => {
    const { canvas, onPour, onNotice, onSession } = mount(true)

    fireEvent.mouseDown(canvas, BLANK)

    expect(onNotice).toHaveBeenCalledWith('请点击容器')
    expect(onPour).not.toHaveBeenCalled()
    const last = onSession.mock.calls.at(-1)?.[0] as Session | undefined
    expect(last ? last.pourSourceUid : 'src').toBe('src')
  })

  it('未选源点空白：提示先点源容器', () => {
    const { canvas, onNotice, onPickPour } = mount(false)

    fireEvent.mouseDown(canvas, BLANK)

    expect(onNotice).toHaveBeenCalledWith('请先点击源容器')
    expect(onPickPour).not.toHaveBeenCalled()
  })

  it('无长按定时器：点目标后不因 mouseup 自动提交', () => {
    const { canvas, onPour } = mount(true)

    fireEvent.mouseDown(canvas, DST)
    now += 5_000
    fireEvent.mouseUp(canvas)
    // 旧手势会在松手时按计时体积提交；新交互必须等用户确认
    expect(onPour).not.toHaveBeenCalled()
    expect(document.querySelector('.pour-dialog')).toBeTruthy()
  })
})
