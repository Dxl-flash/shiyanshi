import { useEffect, useRef, useState } from 'react'
import { labStore, useLabState } from '../engine/store'

interface Props {
  readOnly: boolean
  onReplayView: (step: number) => void
  onAddWait: () => void
}

export function Timeline({ readOnly, onReplayView, onAddWait }: Props) {
  const state = useLabState()
  const steps = labStore.timelineSteps()
  const cursor = state.cursor
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [menuStep, setMenuStep] = useState<number | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!playing) {
      if (timerRef.current) window.clearInterval(timerRef.current)
      return
    }
    timerRef.current = window.setInterval(() => {
      const current = labStore.getCursor()
      if (current >= labStore.totalSteps()) {
        labStore.seek(0)
        setPlaying(false)
      } else {
        labStore.seek(current + 1)
      }
    }, Math.max(220, 900 / speed))
    return () => { if (timerRef.current) window.clearInterval(timerRef.current) }
  }, [playing, speed])

  useEffect(() => {
    if (readOnly) setPlaying(false)
  }, [readOnly])

  const playable = !readOnly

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
            <div className="step-wrap" key={step.step} onMouseLeave={() => setMenuStep(null)}>
              <button
                className={classes.join(' ')}
                onClick={() => { if (!readOnly) { setPlaying(false); labStore.seek(step.step) } }}
                onMouseEnter={() => { if (!readOnly && step.actionId) setMenuStep(step.step) }}
                title={`${step.label}${step.deleted ? ' · 已删除' : ''}${step.invalid ? ' · 已失效' : ''}${step.matchedRuleNames.length > 0 ? ` · 命中规则：${step.matchedRuleNames.join('、')}` : ''}`}
              >
                <span className="step-num">{step.step}</span>
                <span className="step-label">{step.label}</span>
                {step.matchedRuleNames.length > 0 && (
                  <span className="step-flag rule" title={step.matchedRuleNames.join('、')}>规则</span>
                )}
                {step.deleted && <span className="step-flag">已删除</span>}
                {step.invalid && <span className="step-flag warn">已失效</span>}
              </button>
              {menuStep === step.step && step.actionId && !readOnly && (
                <div className="step-menu">
                  <button onClick={() => { setMenuStep(null); onReplayView(step.step) }}>回放查看</button>
                  <button
                    disabled={step.deleted || step.invalid}
                    onClick={() => { setMenuStep(null); labStore.continueFrom(step.actionId!) }}
                  >
                    从这里继续
                  </button>
                  {step.deleted ? (
                    <button onClick={() => { setMenuStep(null); labStore.restoreStep(step.actionId!) }}>恢复此步</button>
                  ) : (
                    <button onClick={() => { setMenuStep(null); labStore.deleteStep(step.actionId!) }}>删除此步</button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
