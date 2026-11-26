import contentPackJson from '../content/content-pack.json'
import { loadContentPack } from '../content/loadContentPack'
import type { ContainerDef, Segment } from '../content/types'
import { buildCalibratedTable, heightAtVolumeMm, type VolumeTable } from '../geometry/geometry'
import { formatVolume } from '../units/units'
import { drawScene, type FlaskView } from './scene'

declare global {
  interface Window {
    __spikeReady?: boolean
  }
}

const loaded = loadContentPack(contentPackJson)
if (!loaded.pack) throw new Error(`内容包不合法: ${loaded.errors.join('; ')}`)
const pack = loaded.pack

interface FlaskGeometry {
  segments: Segment[]
  table: VolumeTable
  capacityUl: number
  errorRatio: number
  wallThicknessMm: number
  outer: { heightMm: number; baseDiameterMm: number; neckDiameterMm: number }
  graduationsMl: number[]
}

function buildFlask(id: string): FlaskGeometry {
  const flask = pack.containers.find((item) => item.id === id) as ContainerDef | undefined
  if (!flask) throw new Error(`缺少容器 ${id}`)
  const calibration = buildCalibratedTable(flask.geometry.segments, flask.capacityUl)
  return {
    segments: flask.geometry.segments,
    table: calibration.table,
    capacityUl: flask.capacityUl,
    errorRatio: calibration.errorRatio,
    wallThicknessMm: flask.geometry.wallThicknessMm,
    outer: flask.geometry.outer ?? {
      heightMm: flask.geometry.mouth.heightMm,
      baseDiameterMm: flask.geometry.mouth.outerDiameterMm,
      neckDiameterMm: flask.geometry.mouth.outerDiameterMm,
    },
    graduationsMl: flask.geometry.graduationsMl,
  }
}

const mainFlask = buildFlask('flask-250')
const smallFlask = buildFlask('flask-125')
const largeFlask = buildFlask('flask-5000')
const mainScale = 2
const compareScale = 0.75

function mustQuery<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`缺少页面元素 ${selector}`)
  return element
}

const canvas = mustQuery<HTMLCanvasElement>('#scene')
const panel = mustQuery<HTMLElement>('#panel')
const volumeInput = mustQuery<HTMLInputElement>('#volume')
const volumeLabel = mustQuery<HTMLElement>('#volume-label')
const reagentSelect = mustQuery<HTMLSelectElement>('#reagent')
const shakeInput = mustQuery<HTMLInputElement>('#shake')
const sealInput = mustQuery<HTMLInputElement>('#seal')
const compareInput = mustQuery<HTMLInputElement>('#compare')
const resetButton = mustQuery<HTMLButtonElement>('#reset')
const undoButton = mustQuery<HTMLButtonElement>('#undo')
const readout = mustQuery<HTMLElement>('#readout')
const historyLabel = mustQuery<HTMLElement>('#history')
const fpsLabel = mustQuery<HTMLElement>('#fps')

const context = canvas.getContext('2d')
if (!context) throw new Error('无法获取画布上下文')
const ctx = context

const params = new URLSearchParams(window.location.search)

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

const state = {
  volumeUl: clamp(Number(params.get('volume') ?? 125) * 1000, 0, mainFlask.capacityUl),
  reagentId: params.get('reagent') ?? 'lb-broth',
  shaking: params.get('shake') === '1',
  sealed: params.get('sealed') === '1',
  compare: params.get('compare') !== '0',
  animate: params.get('animate') !== '0',
  ui: params.get('ui') !== '0',
  mainX: 0,
  tableY: 0,
  history: [] as { x: number; tableY: number }[],
}

if (!pack.reagents.some((reagent) => reagent.id === state.reagentId)) {
  state.reagentId = 'lb-broth'
}

let width = 0
let height = 0
let placed = false

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  width = window.innerWidth
  height = window.innerHeight
  canvas.width = Math.floor(width * dpr)
  canvas.height = Math.floor(height * dpr)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (!placed) {
    state.mainX = width * 0.42
    state.tableY = height * 0.82
    placed = true
  }
  state.mainX = clamp(state.mainX, 160, width * 0.62)
  state.tableY = clamp(state.tableY, height * 0.45, height * 0.92)
  if (!state.animate) render(performance.now())
}

function makeView(
  geometry: FlaskGeometry,
  x: number,
  tableY: number,
  scale: number,
  volumeUl: number,
  colorHex: string,
  options: { label?: string; shaking?: boolean; sealed?: boolean; sloshRad?: number } = {},
): FlaskView {
  return {
    x,
    tableY,
    scale,
    outer: geometry.outer,
    segments: geometry.segments,
    table: geometry.table,
    capacityUl: geometry.capacityUl,
    volumeUl,
    colorHex,
    wallThicknessMm: geometry.wallThicknessMm,
    sloshRad: options.sloshRad ?? 0,
    shaking: options.shaking ?? false,
    sealed: options.sealed ?? false,
    label: options.label,
    graduationsMl: geometry.graduationsMl,
  }
}

function render(timeMs: number) {
  const reagent = pack.reagents.find((item) => item.id === state.reagentId) ?? pack.reagents[0]
  const slosh = state.shaking ? Math.sin(timeMs / 280) * 0.045 : 0
  const mainView = makeView(mainFlask, state.mainX, state.tableY, mainScale, state.volumeUl, reagent.color, {
    label: '实验组 1',
    shaking: state.shaking,
    sealed: state.sealed,
    sloshRad: slosh,
  })
  const compare = state.compare
    ? {
        small: makeView(smallFlask, width * 0.8, height * 0.82, compareScale, 0, '#d8ecf7'),
        large: makeView(largeFlask, width * 0.9, height * 0.82, compareScale, 0, '#d8ecf7'),
      }
    : null
  drawScene(ctx, { width, height, timeMs, main: mainView, compare })
}

function updateReadout() {
  const liquidHeight = state.volumeUl > 0 ? heightAtVolumeMm(mainFlask.table, state.volumeUl) : 0
  volumeLabel.textContent = formatVolume(state.volumeUl)
  readout.textContent = `${formatVolume(state.volumeUl)} · 液面 ${liquidHeight.toFixed(1)} mm · 校准误差 ${(mainFlask.errorRatio * 100).toFixed(2)}%`
  historyLabel.textContent = `拖动记录：${state.history.length} 条`
  undoButton.disabled = state.history.length === 0
}

function syncControls() {
  volumeInput.value = String(Math.round(state.volumeUl / 1000))
  reagentSelect.value = state.reagentId
  shakeInput.checked = state.shaking
  sealInput.checked = state.sealed
  compareInput.checked = state.compare
}

for (const reagent of pack.reagents) {
  const option = document.createElement('option')
  option.value = reagent.id
  option.textContent = reagent.shortName
  reagentSelect.append(option)
}

volumeInput.max = String(Math.round(mainFlask.capacityUl / 1000))
volumeInput.addEventListener('input', () => {
  state.volumeUl = clamp(Number(volumeInput.value) * 1000, 0, mainFlask.capacityUl)
  updateReadout()
  if (!state.animate) render(performance.now())
})
reagentSelect.addEventListener('change', () => {
  state.reagentId = reagentSelect.value
  if (!state.animate) render(performance.now())
})
shakeInput.addEventListener('change', () => {
  state.shaking = shakeInput.checked
  if (!state.animate) render(performance.now())
})
sealInput.addEventListener('change', () => {
  state.sealed = sealInput.checked
  if (!state.animate) render(performance.now())
})
compareInput.addEventListener('change', () => {
  state.compare = compareInput.checked
  if (!state.animate) render(performance.now())
})
resetButton.addEventListener('click', () => {
  state.volumeUl = 125000
  state.reagentId = 'lb-broth'
  state.shaking = false
  state.sealed = false
  state.compare = true
  state.history = []
  state.mainX = width * 0.42
  state.tableY = height * 0.82
  syncControls()
  updateReadout()
  render(performance.now())
})
undoButton.addEventListener('click', () => {
  const previous = state.history.pop()
  if (previous) {
    state.mainX = previous.x
    state.tableY = previous.tableY
    updateReadout()
    if (!state.animate) render(performance.now())
  }
})

let dragging: { dx: number; dy: number; startX: number; startY: number; moved: boolean } | null = null

function scenePoint(event: PointerEvent) {
  const rect = canvas.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function hitMain(x: number, y: number) {
  const flaskHeight = mainFlask.outer.heightMm * mainScale
  const halfBase = (mainFlask.outer.baseDiameterMm / 2) * mainScale
  return Math.abs(x - state.mainX) <= halfBase && y >= state.tableY - flaskHeight && y <= state.tableY + 8
}

canvas.addEventListener('pointerdown', (event) => {
  const point = scenePoint(event)
  if (!hitMain(point.x, point.y)) return
  dragging = {
    dx: point.x - state.mainX,
    dy: point.y - state.tableY,
    startX: state.mainX,
    startY: state.tableY,
    moved: false,
  }
  canvas.setPointerCapture(event.pointerId)
  event.preventDefault()
})

canvas.addEventListener('pointermove', (event) => {
  if (!dragging) return
  const point = scenePoint(event)
  const nextX = clamp(point.x - dragging.dx, 160, width * 0.62)
  const nextY = clamp(point.y - dragging.dy, height * 0.45, height * 0.92)
  if (Math.abs(nextX - state.mainX) > 0.5 || Math.abs(nextY - state.tableY) > 0.5) dragging.moved = true
  state.mainX = nextX
  state.tableY = nextY
  if (!state.animate) render(performance.now())
})

function endDrag(event: PointerEvent) {
  if (!dragging) return
  if (dragging.moved) {
    state.history.push({ x: dragging.startX, tableY: dragging.startY })
    updateReadout()
  }
  dragging = null
  canvas.releasePointerCapture(event.pointerId)
}

canvas.addEventListener('pointerup', endDrag)
canvas.addEventListener('pointercancel', endDrag)
window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !dragging) return
  state.mainX = dragging.startX
  state.tableY = dragging.startY
  dragging = null
  if (!state.animate) render(performance.now())
})

if (!state.ui) {
  panel.hidden = true
}
if (!state.animate) {
  fpsLabel.hidden = true
}

let ready = false
function markReady() {
  if (ready) return
  ready = true
  window.__spikeReady = true
}

let frameCount = 0
let fpsStart = performance.now()

function loop(now: number) {
  render(now)
  markReady()
  frameCount += 1
  if (now - fpsStart >= 500) {
    fpsLabel.textContent = `${Math.round((frameCount * 1000) / (now - fpsStart))} FPS`
    frameCount = 0
    fpsStart = now
  }
  window.requestAnimationFrame(loop)
}

window.addEventListener('resize', resize)
resize()
syncControls()
updateReadout()

if (state.animate) {
  window.requestAnimationFrame(loop)
} else {
  render(performance.now())
  markReady()
}
