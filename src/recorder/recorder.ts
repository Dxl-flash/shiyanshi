import type { LabAction } from '../types'
import { replay } from '../engine/actions'
import { renderLab } from '../canvas/render'
import { ACTION_LABELS } from '../data/items'
import { recordingFlag } from './recordingFlag'

export interface RecordOptions {
  actions: LabAction[]
  canvas: HTMLCanvasElement
  speed: number
  captions: boolean
  onProgress?: (ratio: number) => void
}

export interface RecordResult {
  blob: Blob
  filename: string
}

interface TimelineEvent {
  at: number
  action: LabAction
  step: number
}

function buildTimeline(actions: LabAction[]): { events: TimelineEvent[]; duration: number } {
  const events: TimelineEvent[] = []
  let at = 0
  actions.forEach((action, index) => {
    at += action.time
    events.push({ at, action, step: index + 1 })
  })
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

  const { actions, canvas, speed, captions, onProgress } = options
  if (actions.length === 0) throw new Error('还没有可录制的操作，请先做几步实验')
  const rect = canvas.getBoundingClientRect()
  const width = rect.width
  const height = rect.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法获取画布上下文')

  const { events, duration } = buildTimeline(actions)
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

    await new Promise<void>((resolve) => {
      const frame = () => {
        const elapsed = (performance.now() - startedAt) * speed
        let step = 0
        while (lastEventIndex < events.length && events[lastEventIndex].at <= elapsed) {
          step = events[lastEventIndex].step
          lastEventIndex += 1
        }
        if (step === 0 && lastEventIndex > 0) step = events[events.length - 1].step

        const state = replay(actions, step)
        renderLab({
          ctx,
          state,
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
  const text = `${ACTION_LABELS[current.action.type]} · ${current.action.note ?? '按步骤完成操作'}`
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
