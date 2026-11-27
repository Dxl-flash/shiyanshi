/**
 * 规则表现动画库（S4-07，spec 6.6 / data-formats §3.4）。
 *
 * 只负责「视图层怎么动」：规则引擎（匹配、把表现写进状态）是第 6 步的工作。
 * 纯视图状态，不进存档、不影响回放结果（BR-19：动效只负责表现）。
 *
 * 约定（data-formats §3.4）：
 * - durationSec = 0 → 持续，直到被同类表现覆盖；> 0 → 播放这么多秒后回到原状。
 * - 同类表现覆盖前一条（后一条优先）。
 */

export type EffectType =
  | 'noChange' | 'colorChange' | 'turbidity' | 'precipitate' | 'bubbles'
  | 'mist' | 'temperatureHint' | 'volumeChange' | 'addComponent'
  | 'consumeComponent' | 'text'

export type TurbidityLevel = 'clear' | 'slight' | 'moderate' | 'heavy'
export type Intensity = 'low' | 'medium' | 'high'
export type Amount = 'low' | 'medium' | 'high'

/** 与 rules.json 表现条目同构（data-formats §3.4）。 */
export interface EffectSpec {
  type: EffectType
  color?: string
  durationSec?: number
  level?: TurbidityLevel
  amount?: Amount
  intensity?: Intensity
  mode?: 'hot' | 'cold'
  deltaUl?: number
  text?: string
  reagentId?: string
  name?: string
  volumeUl?: number
}

interface ActiveEffect {
  spec: EffectSpec
  start: number
}

const effectsByUid = new Map<string, ActiveEffect[]>()

/** 浑浊度 → 液体白色叠加不透明度。 */
export const TURBIDITY_ALPHA: Record<TurbidityLevel, number> = {
  clear: 0, slight: 0.16, moderate: 0.32, heavy: 0.5,
}

/** 气泡强度 → 每帧粒子数（visual-style §6：低/中/高 = 3/8/16）。 */
export const BUBBLE_COUNT: Record<Intensity, number> = { low: 3, medium: 8, high: 16 }

/** 沉淀量 → 粒子数与铺底厚度系数。 */
export const PRECIPITATE_AMOUNT: Record<Amount, number> = { low: 0.5, medium: 1, high: 1.6 }

/** 注册一条表现；同 uid 同 type 覆盖前一条（spec 6.6）。durationSec>0 的过期由查询端过滤。 */
export function startEffect(uid: string, spec: EffectSpec, time: number): void {
  const list = (effectsByUid.get(uid) ?? []).filter((e) => e.spec.type !== spec.type)
  list.push({ spec, start: time })
  effectsByUid.set(uid, list)
}

export function clearEffects(uid: string): void {
  effectsByUid.delete(uid)
}

export function clearAllEffects(): void {
  effectsByUid.clear()
}

function isExpired(effect: ActiveEffect, time: number): boolean {
  const dur = effect.spec.durationSec ?? 0
  if (dur <= 0) return false
  return time - effect.start >= dur * 1000
}

/** 当前仍在播放的表现（已过滤过期）。 */
export function activeEffects(uid: string, time: number): EffectSpec[] {
  const list = effectsByUid.get(uid)
  if (!list) return []
  const alive = list.filter((e) => !isExpired(e, time))
  if (alive.length !== list.length) effectsByUid.set(uid, alive)
  return alive.map((e) => e.spec)
}

function findEffect(uid: string, type: EffectType, time: number): ActiveEffect | null {
  const list = effectsByUid.get(uid)
  if (!list) return null
  const found = [...list].reverse().find((e) => e.spec.type === type && !isExpired(e, time))
  return found ?? null
}

/** 播放进度 0→1；durationSec=0（持续）视为 1。 */
function progressOf(effect: ActiveEffect, time: number): number {
  const dur = effect.spec.durationSec ?? 0
  if (dur <= 0) return 1
  return Math.min(1, (time - effect.start) / (dur * 1000))
}

/**
 * 变色：返回目标色与渐变进度（0→1，缓动）。
 * durationSec=0 → 立即（progress=1）且持续；>0 → 播放期渐变，过期后回原色。
 */
export function colorChangeState(
  uid: string, time: number,
): { color: string; progress: number } | null {
  const effect = findEffect(uid, 'colorChange', time)
  if (!effect || !effect.spec.color) return null
  const raw = progressOf(effect, time)
  // ease-in-out，避免机械感
  const progress = raw * raw * (3 - 2 * raw)
  return { color: effect.spec.color, progress }
}

/** 浑浊：返回叠加级别与进度；过期返回 null（回澄清）。 */
export function turbidityState(
  uid: string, time: number,
): { level: TurbidityLevel; progress: number } | null {
  const effect = findEffect(uid, 'turbidity', time)
  if (!effect || !effect.spec.level) return null
  return { level: effect.spec.level, progress: progressOf(effect, time) }
}

/** 气泡：效果驱动的强度（与设备运行的气泡叠加取更强者由绘制端决定）。 */
export function bubbleState(
  uid: string, time: number,
): { intensity: Intensity; progress: number } | null {
  const effect = findEffect(uid, 'bubbles', time)
  if (!effect || !effect.spec.intensity) return null
  return { intensity: effect.spec.intensity, progress: progressOf(effect, time) }
}

/** 雾气：瓶口冒雾。 */
export function mistState(
  uid: string, time: number,
): { color: string; intensity: Intensity; progress: number } | null {
  const effect = findEffect(uid, 'mist', time)
  if (!effect) return null
  return {
    color: effect.spec.color ?? 'rgba(255,255,255,0.9)',
    intensity: effect.spec.intensity ?? 'medium',
    progress: progressOf(effect, time),
  }
}

/** 温度提示：hot → 暖光水汽；cold → 结霜。 */
export function temperatureState(
  uid: string, time: number,
): { mode: 'hot' | 'cold'; progress: number } | null {
  const effect = findEffect(uid, 'temperatureHint', time)
  if (!effect) return null
  return { mode: effect.spec.mode ?? 'hot', progress: progressOf(effect, time) }
}

/** 沉淀进度（0→1，2.5 s 完成）；未触发返回 null。 */
export function precipitatePhase(uid: string, time: number): number | null {
  const effect = findEffect(uid, 'precipitate', time)
  if (!effect) return null
  const raw = progressOf(effect, time)
  const dur = effect.spec.durationSec ?? 0
  // durationSec=0 视为 2.5 s 的默认沉淀动画
  const elapsed = dur > 0 ? raw : Math.min(1, raw)
  return Math.max(0, elapsed)
}

export function precipitateColor(uid: string, time: number): string {
  const effect = findEffect(uid, 'precipitate', time)
  return effect?.spec.color ?? 'rgba(45, 70, 90, 0.9)'
}

export function precipitateAmount(uid: string, time: number): Amount {
  const effect = findEffect(uid, 'precipitate', time)
  return effect?.spec.amount ?? 'medium'
}

/** 场景文字提示（叠加在容器上方）。 */
export function textState(
  uid: string, time: number,
): { text: string; progress: number } | null {
  const effect = findEffect(uid, 'text', time)
  if (!effect || !effect.spec.text) return null
  return { text: effect.spec.text, progress: progressOf(effect, time) }
}

/** 11 种表现的参数校验（供第 6 步规则校验与本步单测复用）。 */
export function validateEffect(spec: EffectSpec): string | null {
  const dur = spec.durationSec
  if (dur !== undefined && (!Number.isFinite(dur) || dur < 0)) {
    return `表现 ${spec.type}: durationSec 必须 >= 0`
  }
  switch (spec.type) {
    case 'colorChange':
      if (!spec.color || !/^#[0-9A-Fa-f]{6}$/.test(spec.color)) {
        return 'colorChange: 需要 #RRGGBB 颜色'
      }
      return null
    case 'turbidity':
      if (!spec.level || !(spec.level in TURBIDITY_ALPHA)) {
        return 'turbidity: level 必须是 clear/slight/moderate/heavy'
      }
      return null
    case 'precipitate':
      if (spec.amount && !(spec.amount in PRECIPITATE_AMOUNT)) {
        return 'precipitate: amount 必须是 low/medium/high'
      }
      return null
    case 'bubbles':
    case 'mist':
      if (spec.intensity && !(spec.intensity in BUBBLE_COUNT)) {
        return `${spec.type}: intensity 必须是 low/medium/high`
      }
      return null
    case 'temperatureHint':
      if (spec.mode && spec.mode !== 'hot' && spec.mode !== 'cold') {
        return 'temperatureHint: mode 必须是 hot/cold'
      }
      return null
    case 'volumeChange':
      if (typeof spec.deltaUl !== 'number' || !Number.isFinite(spec.deltaUl)) {
        return 'volumeChange: 需要数值 deltaUl'
      }
      return null
    case 'addComponent':
      if (!spec.reagentId && !spec.name) {
        return 'addComponent: 需要 reagentId 或 name'
      }
      return null
    case 'consumeComponent':
      if (!spec.reagentId && !spec.name) {
        return 'consumeComponent: 需要 reagentId 或 name'
      }
      return null
    case 'text':
      if (!spec.text) return 'text: 需要文字内容'
      return null
    case 'noChange':
      return null
    default:
      return `未知表现类型：${(spec as EffectSpec).type}`
  }
}
