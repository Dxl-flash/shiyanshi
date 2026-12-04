import type { LabState } from '../types'
import type { Action } from '../domain/types'
import { renderLab } from '../canvas/render'
import { recordingFlag } from './recordingFlag'

/**
 * 视频录制（spec 7.1、D-39、US-42/45）。
 *
 * - 录整条时间线；已删除步骤不录。
 * - 每步：操作状态出现后停留 dwellMs（默认 2 s），可调。
 * - 字幕：captionOverrides 优先，否则动作 note，否则默认摘要；只影响视频。
 * - 规则表现 durationSec 按真实秒数拉长该步停留（TC-VIDEO-003）。
 */

export interface RecordOptions {
  actions: Action[]
  getStateAt: (step: number) => LabState
  canvas: HTMLCanvasElement
  speed: number
  captions: boolean
  /** 动作 id → 自定义字幕（存档 captionOverrides）。 */
  captionOverrides?: Record<string, string>
  /** 每步停留毫秒，默认 2000（D-39、US-64 可来自 config）。 */
  dwellMs?: number
  /** 0-based 步下标 → 该步规则表现最长 durationSec。 */
  effectDurationsByStep?: Map<number, number>
  /** v1.1 US-59：起始步号（1-based，含该步）；默认 1。 */
  startStep?: number
  /** v1.1 US-59：排除的步号（1-based，与时间线 step 一致）。 */
  excludeSteps?: number[]
  /** 进入某步时同步视觉表现；step 为已执行步数，elapsed 为录制时钟。 */
  onStep?: (step: number, elapsed: number) => void
  onProgress?: (ratio: number) => void
}

export interface RecordResult {
  blob: Blob
  filename: string
}

export interface TimelineEvent {
  at: number
  action: Action
  step: number
  label: string
  /** 本步在时间线上占据的毫秒数（含停留与表现拉长）。 */
  holdMs: number
}

export const DEFAULT_DWELL_MS = 2000

export function summarize(action: Action): string {
  switch (action.type) {
    case 'PLACE':
      return '放置器材'
    case 'MOVE':
      return '移动器材'
    case 'OPEN':
      return '开盖'
    case 'CLOSE':
      return '盖盖'
    case 'LABEL':
      return action.payload.text ? `贴标签「${action.payload.text}」` : '清除标签'
    case 'ADD_LIQUID':
      return action.payload.toWaste ? '排液到弃去区' : '加入液体'
    case 'POUR':
      return '倾倒'
    case 'SET_PARAM':
      return `设为 ${action.payload.value}`
    case 'SET_DISPLAY_SCALE':
      return `显示大小 ${action.payload.scale}×`
    case 'WAIT_NOTE':
      return `等待 ${action.payload.durationSec} 秒`
    case 'OBSERVE':
      return action.payload.text ? `观察：${action.payload.text}` : '观察'
    case 'DISCARD':
      return '丢弃'
    case 'LOAD_DEVICE':
      return '装入设备'
    case 'UNLOAD_DEVICE':
      return '取出设备'
    case 'START_DEVICE':
      return '启动设备'
    case 'STOP_DEVICE':
      return '停止设备'
    case 'SHAKE':
      return '震荡'
    case 'CENTRIFUGE':
      return '离心'
    case 'INCUBATE':
      return '孵育'
    case 'UNSUPPORTED':
      return '无法转换的步骤'
    default:
      return '操作'
  }
}

/** 默认字幕：note → 摘要。 */
export function defaultCaption(action: Action): string {
  return action.note?.trim() || summarize(action)
}

/** 有效字幕：覆盖 → note → 摘要；覆盖为空串时回退默认（US-45）。 */
export function effectiveCaption(
  action: Action,
  overrides?: Record<string, string>,
): string {
  const override = overrides?.[action.id]?.trim()
  return override || defaultCaption(action)
}

/**
 * 构建录制时间轴。已删除步骤跳过；停留 = max(dwellMs, 该步表现 duration)。
 * v1.1：`startStep`/`excludeSteps` 只过滤本次导出，不改时间线（US-59、BR-23、D-80）。
 * 导出供单元测试（TC-VIDEO-001～003、TC-V11-REC）。
 */
export function buildTimeline(
  actions: Action[],
  options: {
    captionOverrides?: Record<string, string>
    dwellMs?: number
    effectDurationsByStep?: Map<number, number>
    startStep?: number
    excludeSteps?: number[]
  } = {},
): { events: TimelineEvent[]; duration: number } {
  const dwellMs = Math.max(0, options.dwellMs ?? DEFAULT_DWELL_MS)
  const startStep = Math.max(1, Math.floor(options.startStep ?? 1))
  const exclude = new Set(options.excludeSteps ?? [])
  const events: TimelineEvent[] = []
  let at = 0
  actions.forEach((action, index) => {
    if (action.deleted) return
    const step = index + 1
    if (step < startStep) return
    if (exclude.has(step)) return
    const effectSec = options.effectDurationsByStep?.get(index) ?? 0
    const holdMs = Math.max(dwellMs, effectSec * 1000)
    at += holdMs
    events.push({
      at,
      action,
      step,
      label: effectiveCaption(action, options.captionOverrides),
      holdMs,
    })
  })
  // 末步多留 1.8 s 收尾画面
  return { events, duration: at + 1800 }
}

function pickMimeType(): string {
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) return mime
  }
  return 'video/webm'
}

export function canRecord(): boolean {
  return typeof MediaRecorder !== 'undefined'
    && typeof HTMLCanvasElement !== 'undefined'
    && typeof HTMLCanvasElement.prototype.captureStream === 'function'
}

export async function recordSession(options: RecordOptions): Promise<RecordResult> {
  if (!canRecord()) throw new Error('当前浏览器不支持视频录制，请使用 Chrome 或 Edge')

  const {
    actions, getStateAt, canvas, speed, captions,
    captionOverrides, dwellMs, effectDurationsByStep, startStep, excludeSteps, onStep, onProgress,
  } = options
  const { events, duration } = buildTimeline(actions, {
    captionOverrides, dwellMs, effectDurationsByStep, startStep, excludeSteps,
  })
  if (events.length === 0) throw new Error('还没有可录制的操作，请先做几步实验')

  const rect = canvas.getBoundingClientRect()
  const width = rect.width
  const height = rect.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法获取画布上下文')

  const stream = canvas.captureStream(30)
  const chunks: BlobPart[] = []
  const recorder = new MediaRecorder(stream, {
    mimeType: pickMimeType(),
    videoBitsPerSecond: 2_500_000,
  })

  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data) }

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => reject(new Error('录制过程中出现错误'))
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }))
  })

  recordingFlag.active = true
  try {
    recorder.start(100)
    const startedAt = performance.now()
    let lastEventIndex = 0
    let currentStep = 0
    onStep?.(0, 0)

    await new Promise<void>((resolve) => {
      const frame = () => {
        const elapsed = (performance.now() - startedAt) * speed
        while (lastEventIndex < events.length && events[lastEventIndex].at <= elapsed) {
          currentStep = events[lastEventIndex].step
          lastEventIndex += 1
          onStep?.(currentStep, elapsed)
        }

        renderLab({
          ctx,
          state: getStateAt(currentStep),
          selectedUid: null,
          hoverUid: null,
          time: elapsed,
          width,
          height,
        })

        if (captions) drawCaption(ctx, events, elapsed, width, height)
        drawProgress(ctx, Math.min(1, elapsed / duration), width, height)

        onProgress?.(Math.min(1, elapsed / duration))
        if (elapsed < duration) requestAnimationFrame(frame)
        else resolve()
      }
      requestAnimationFrame(frame)
    })

    recorder.stop()
    const blob = await done
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    return { blob, filename: `实验操作教学-${stamp}.webm` }
  } finally {
    recordingFlag.active = false
    stream.getTracks().forEach((t) => t.stop())
  }
}

function drawCaption(
  ctx: CanvasRenderingContext2D,
  events: TimelineEvent[],
  elapsed: number,
  width: number,
  height: number,
) {
  const current = [...events].reverse().find((e) => e.at <= elapsed)
  if (!current) return
  const text = current.label
  ctx.save()
  ctx.font = '15px system-ui, sans-serif'
  const tw = ctx.measureText(text).width
  const boxW = Math.min(width - 60, tw + 42)
  const bx = (width - boxW) / 2
  const by = height - 72
  ctx.fillStyle = 'rgba(12, 22, 30, 0.86)'
  ctx.beginPath()
  ctx.roundRect(bx, by, boxW, 34, 8)
  ctx.fill()
  ctx.fillStyle = '#e8f4fb'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // 不遮挡关键画面：底部字幕条 + 最大宽度限制
  ctx.fillText(text, width / 2, by + 17, boxW - 28)
  ctx.restore()
}

function drawProgress(ctx: CanvasRenderingContext2D, ratio: number, width: number, height: number) {
  ctx.save()
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.fillRect(0, height - 6, width, 6)
  ctx.fillStyle = '#5ec4ff'
  ctx.fillRect(0, height - 6, width * ratio, 6)
  ctx.restore()
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
