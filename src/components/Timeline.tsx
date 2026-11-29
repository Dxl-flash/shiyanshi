import { useEffect, useRef, useState } from 'react'
import { labStore, useLabState } from '../engine/store'

interface Props {
  readOnly: boolean
  onReplayView: (step: number) => void
  onAddWait: () => void
}

/** 菜单锚点：用 fixed 定位，避免被时间线横向滚动容器裁切。 */
interface MenuAnchor {
  step: number
  left: number
  /** 菜单底部贴在锚点上方 4px（时间线在屏幕底部，菜单向上弹）。 */
  bottom: number
}

export function Timeline({ readOnly, onReplayView, onAddWait }: Props) {
  const state = useLabState()
  const steps = labStore.timelineSteps()
  const cursor = state.cursor
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [menu, setMenu] = useState<MenuAnchor | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!playing) {
      if (timerRef.current) window.clearInterval(timerRef.current)
      return
    }
    timerRef.current = window.setInterval(() => {
      const current = labStore.getCursor()
      const total = labStore.totalSteps()
      if (current >= total) {
        labStore.seek(0)
        setPlaying(false)
        return
      }
      // 已删除（灰）与已失效（黄）步骤重放时都跳过（BR-15）：播放只停在有效步骤上。
      const skipSteps = new Set(
        labStore.timelineSteps()
          .filter((item) => item.deleted || item.invalid)
          .map((item) => item.step),
      )
      let next = current + 1
      while (next <= total && skipSteps.has(next)) next += 1
      if (next > total) {
        labStore.seek(total)
        setPlaying(false)
      } else {
        labStore.seek(next)
      }
    }, Math.max(220, 900 / speed))
    return () => { if (timerRef.current) window.clearInterval(timerRef.current) }
  }, [playing, speed])

  useEffect(() => {
    if (readOnly) setPlaying(false)
  }, [readOnly])

  // 点击菜单以外、或按 Esc 时收起。
  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(null) }
    window.addEventListener('click', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu])

  const playable = !readOnly

  function openMenuForElement(step: number, element: HTMLElement): void {
    const rect = element.getBoundingClientRect()
    setMenu({
      step,
      left: rect.left,
      bottom: window.innerHeight - rect.top + 4,
    })
  }

  return (
    <div className="timeline panel">
      <div className="timeline-head">
        <div className="panel-title inline">
          步骤时间线 <span className="count">{steps.length - 1} 步</span>
        </div>
        <div className="playback">
          <button className="btn tiny" onClick={() => labStore.seek(0)} disabled={!playable} title="回到开始">⏮</button>
          <button className="btn tiny" onClick={() => labStore.undo()} disabled={!playable} title="撤销">↶</button>
          <button className="btn tiny primary" onClick={() => setPlaying(!playing)} disabled={!playable} title="回放">
            {playing ? '⏸' : '▶'}
          </button>
          <button className="btn tiny" onClick={() => labStore.redo()} disabled={!playable} title="重做">↷</button>
          <button className="btn tiny" onClick={() => labStore.seek(labStore.totalSteps())} disabled={!playable} title="跳到最后">⏭</button>
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="回放速度" className="speed">
            <option value={0.5}>0.5×</option>
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
          <button className="btn tiny" onClick={onAddWait} disabled={!playable}>添加等待说明</button>
        </div>
      </div>
      <div className="step-track">
        {steps.map((step) => {
          const classes = ['step-chip']
          if (step.step === cursor) classes.push('active')
          else if (step.step < cursor) classes.push('done')
          if (step.deleted) classes.push('deleted')
          if (step.invalid) classes.push('invalid')
          return (
            <div className="step-wrap" key={step.step}>
              <button
                className={classes.join(' ')}
                onClick={(event) => {
                  if (readOnly) return
                  setPlaying(false)
                  labStore.seek(step.step)
                  event.stopPropagation()
                }}
                onMouseEnter={(event) => {
                  if (!readOnly && step.actionId) openMenuForElement(step.step, event.currentTarget)
                }}
                onContextMenu={(event) => {
                  // 网页右键默认弹浏览器菜单：拦下，改弹步骤菜单。
                  if (readOnly || !step.actionId) return
                  event.preventDefault()
                  event.stopPropagation()
                  openMenuForElement(step.step, event.currentTarget)
                }}
                title={`${step.label}${step.deleted ? ' · 已删除' : ''}${step.invalid ? ' · 已失效' : ''}${step.matchedRuleNames.length > 0 ? ` · 命中规则：${step.matchedRuleNames.join('、')}` : ''}（悬停或右键打开菜单）`}
              >
                <span className="step-num">{step.step}</span>
                <span className="step-label">{step.label}</span>
                {step.matchedRuleNames.length > 0 && (
                  <span className="step-flag rule" title={step.matchedRuleNames.join('、')}>规则</span>
                )}
                {step.deleted && <span className="step-flag">已删除</span>}
                {step.invalid && <span className="step-flag warn">已失效</span>}
                {step.actionId && !readOnly && <span className="step-more" aria-hidden>⋯</span>}
              </button>
            </div>
          )
        })}
      </div>
      {menu && (() => {
        const step = steps.find((item) => item.step === menu.step)
        if (!step || !step.actionId || readOnly) return null
        return (
          <div
            className="step-menu step-menu-fixed"
            style={{ left: menu.left, bottom: menu.bottom }}
            onClick={(event) => event.stopPropagation()}
            onMouseLeave={() => setMenu(null)}
          >
            <button onClick={() => { setMenu(null); onReplayView(step.step) }}>回放查看</button>
            <button
              disabled={step.deleted || step.invalid}
              onClick={() => { setMenu(null); labStore.continueFrom(step.actionId!) }}
            >
              从这里继续
            </button>
            <button
              disabled={step.deleted}
              title="只影响视频字幕，不改时间线记录"
              onClick={() => {
                setMenu(null)
                const current = labStore.getCaption(step.actionId!) ?? ''
                const next = window.prompt(
                  '步骤字幕（留空恢复默认；只影响视频）',
                  current || step.label,
                )
                if (next !== null) labStore.setCaption(step.actionId!, next)
              }}
            >
              编辑字幕
            </button>
            {step.deleted ? (
              <button onClick={() => { setMenu(null); labStore.restoreStep(step.actionId!) }}>恢复此步</button>
            ) : (
              <button onClick={() => { setMenu(null); labStore.deleteStep(step.actionId!) }}>删除此步</button>
            )}
          </div>
        )
      })()}
    </div>
  )
}
