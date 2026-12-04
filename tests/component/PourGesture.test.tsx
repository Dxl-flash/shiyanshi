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

/** 倾倒手势回归：快速单击有提示且保留源；按住≥100ms 提交；点空白有提示。 */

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
  const onPour = vi.fn()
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

describe('倾倒手势（规范流程 B）', () => {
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

  it('快速单击目标：提示按住、保留源、不提交', () => {
    const { canvas, onPour, onNotice, onSession } = mount(true)

    fireEvent.mouseDown(canvas, DST)
    // 按压时长 < 100ms（不推进 performance.now）
    fireEvent.mouseUp(canvas)

    expect(onNotice).toHaveBeenCalledWith('按住目标容器不放才能倾倒')
    expect(onPour).not.toHaveBeenCalled()
    const last = onSession.mock.calls.at(-1)?.[0] as Session
    expect(last.pourSourceUid).toBe('src')
    expect(last.pourVolumeUl).toBe(0)
  })

  it('按住 150ms 松手：按现算体积提交并清源', () => {
    const { canvas, onPour, onSession } = mount(true)

    fireEvent.mouseDown(canvas, DST)
    now += 150
    fireEvent.mouseUp(canvas)

    // 150ms × 2500 μL/s = 375 μL
    expect(onPour).toHaveBeenCalledWith('src', 'dst', 375)
    const last = onSession.mock.calls.at(-1)?.[0] as Session
    expect(last.pourSourceUid).toBeNull()
  })

  it('已选源后点空白：提示点击容器，源保留', () => {
    const { canvas, onPour, onNotice, onSession } = mount(true)

    fireEvent.mouseDown(canvas, BLANK)

    expect(onNotice).toHaveBeenCalledWith('请点击容器')
    expect(onPour).not.toHaveBeenCalled()
    const last = onSession.mock.calls.at(-1)?.[0] as Session | undefined
    // 未进入倒液手势：session 无需回写，但源必须还在
    expect(last ? last.pourSourceUid : 'src').toBe('src')
  })

  it('未选源点空白：提示先点源容器', () => {
    const { canvas, onNotice, onPickPour } = mount(false)

    fireEvent.mouseDown(canvas, BLANK)

    expect(onNotice).toHaveBeenCalledWith('请先点击源容器')
    expect(onPickPour).not.toHaveBeenCalled()
  })

  it('Esc 取消进行中的倒液：回滚并提示', () => {
    const { canvas, onPour, onNotice, onSession } = mount(true)

    fireEvent.mouseDown(canvas, DST)
    now += 150
    fireEvent.keyDown(window, { key: 'Escape' })

    expect(onPour).not.toHaveBeenCalled()
    expect(onNotice).toHaveBeenCalledWith('已取消倾倒')
    const last = onSession.mock.calls.at(-1)?.[0] as Session
    expect(last.pourSourceUid).toBeNull()
  })
})
