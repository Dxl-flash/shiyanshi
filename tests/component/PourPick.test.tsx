import { fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LabCanvas } from '../../src/components/LabCanvas'
import { renderLab } from '../../src/canvas/render'
import type { ItemInstance, LabState } from '../../src/types'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { createSession, pickPourSource, selectTool, type Session } from '../../src/interaction/toolSession'
import { setItems, ITEM_MAP } from '../../src/data/items'
import { buildItemDefs } from '../../src/data/catalog'

/** 选源反馈回归：点源调 onPickPour；pourSource 画 lifted 青蓝高亮（与普通选中蓝框区分）。 */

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

/** 源容器中心（flask x=200 + CENTER.dx 37；y=150 + dy 48）。 */
const SRC = { clientX: 237, clientY: 198 }

describe('倾倒选源（点击分支）', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('未选源点有液开盖容器 → onPickPour(src)', () => {
    const onPickPour = vi.fn()
    const noop = vi.fn()
    const utils = render(
      <LabCanvas
        state={viewState()}
        index={index}
        session={pourSession(false)}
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
        onPour={noop}
        onRequestSeal={noop}
        onRequestLabel={noop}
        onRequestDiscard={noop}
        onItemContextMenu={noop}
        onSession={noop}
        onRange={noop}
        onVolume={noop}
        onNotice={noop}
        onPointer={noop}
        externalDragItem={null}
        canvasRef={{ current: null }}
        playheadTime={0}
      />,
    )
    const canvas = utils.container.querySelector('canvas')!
    fireEvent.mouseDown(canvas, SRC)
    expect(onPickPour).toHaveBeenCalledWith('src')
  })
})

describe('pourSource 高亮样式（与普通选中区分）', () => {
  beforeEach(() => {
    if (!ITEM_MAP['flask-250']) setItems(buildItemDefs(index.pack))
  })

  interface Stroke { dash: number[]; strokeStyle: string; lineWidth: number }

  function capture(args: Partial<Parameters<typeof renderLab>[0]>): Stroke[] {
    const calls: Stroke[] = []
    let pending: Stroke | null = null
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get(_t, prop) {
        const p = String(prop)
        if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} })
        if (p === 'measureText') return () => ({ width: 0 })
        if (p === 'canvas') return { width: 900, height: 600 }
        // drawSelection 顺序：save → 设 strokeStyle/lineWidth → setLineDash → stroke
        if (p === 'save') {
          return () => { pending = { dash: [], strokeStyle: '', lineWidth: 0 }; calls.push(pending) }
        }
        if (p === 'setLineDash') return (dash: number[]) => { if (pending) pending.dash = [...dash] }
        if (p === 'lineWidth') return pending?.lineWidth ?? 0
        return () => undefined
      },
      set(_t, prop, value) {
        const p = String(prop)
        if (p === 'strokeStyle' && pending) pending.strokeStyle = String(value)
        if (p === 'lineWidth' && pending) pending.lineWidth = Number(value)
        return true
      },
    })
    renderLab({
      ctx,
      state: viewState(),
      width: 900,
      height: 600,
      time: 0,
      selectedUid: null,
      hoverUid: null,
      index,
      ...args,
    })
    // 只保留画了虚线选框的调用（dash=[5,4]）
    return calls.filter((c) => c.dash[0] === 5 && c.dash[1] === 4)
  }

  it('仅普通选中：#2F6FED 蓝框（不回退）', () => {
    const calls = capture({ selectedUid: 'src' })
    expect(calls.some((c) => c.strokeStyle === '#2F6FED')).toBe(true)
    expect(calls.some((c) => c.strokeStyle === '#38BDF8')).toBe(false)
  })

  it('仅 pourSource：#38BDF8 lifted 青蓝框', () => {
    const calls = capture({ pourSource: 'src' })
    expect(calls.some((c) => c.strokeStyle === '#38BDF8')).toBe(true)
    expect(calls.some((c) => c.strokeStyle === '#2F6FED')).toBe(false)
  })

  it('selectedUid 已是源 + pourSource：升为 lifted 青蓝（点击前后有视觉增量）', () => {
    const calls = capture({ selectedUid: 'src', pourSource: 'src' })
    expect(calls.some((c) => c.strokeStyle === '#38BDF8')).toBe(true)
    expect(calls.some((c) => c.strokeStyle === '#2F6FED')).toBe(false)
  })

  it('无选中无源：不画选中框', () => {
    const calls = capture({ pourSource: null })
    expect(calls).toHaveLength(0)
  })
})
