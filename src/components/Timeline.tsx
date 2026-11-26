import { useEffect, useRef, useState } from 'react'
import { labStore } from '../engine/store'

export function Timeline() {
  const steps = labStore.snapshots()
  const cursor = labStore.getCursor()
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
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

  return (
    <div className="timeline panel">
      <div className="timeline-head">
        <div className="panel-title inline">步骤时间线 <span className="count">{steps.length - 1} 步</span></div>
        <div className="playback">
          <button className="btn tiny" onClick={() => labStore.seek(0)} title="回到开始">⏮</button>
          <button className="btn tiny" onClick={() => labStore.undo()} title="撤销">↶</button>
          <button className="btn tiny primary" onClick={() => setPlaying(!playing)} title="回放">
            {playing ? '⏸' : '▶'}
          </button>
          <button className="btn tiny" onClick={() => labStore.redo()} title="重做">↷</button>
          <button className="btn tiny" onClick={() => labStore.seek(labStore.totalSteps())} title="跳到最后">⏭</button>
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="回放速度" className="speed">
            <option value={0.5}>0.5×</option>
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
        </div>
      </div>
      <div className="step-track">
        {steps.map((s) => (
          <button
            key={s.step}
            className={s.step === cursor ? 'step-chip active' : s.step < cursor ? 'step-chip done' : 'step-chip'}
            onClick={() => { setPlaying(false); labStore.seek(s.step) }}
            title={`${s.label} · ${Math.round(s.time / 1000)}s`}
          >
            <span className="step-num">{s.step}</span>
            <span className="step-label">{s.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
