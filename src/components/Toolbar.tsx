import { useEffect, useRef, useState } from 'react'
import { labStore, useLabState } from '../engine/store'
import { canRecord, downloadBlob, recordSession } from '../recorder/recorder'
import { RulesPanel } from './RulesPanel'

interface Props {
  canvasRef: React.RefObject<HTMLCanvasElement>
}

/** 录制范围（US-59）：全部 / 自定义起点+排除；只影响本次导出（BR-23）。 */
type RangeMode = 'all' | 'custom'

export function Toolbar({ canvasRef }: Props) {
  const state = useLabState()
  const fileRef = useRef<HTMLInputElement>(null)
  const [showRecord, setShowRecord] = useState(false)
  const [showRules, setShowRules] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [captions, setCaptions] = useState(true)
  const [dwellSec, setDwellSec] = useState(2)
  const [rangeMode, setRangeMode] = useState<RangeMode>('all')
  const [startStep, setStartStep] = useState(1)
  const [excludeSteps, setExcludeSteps] = useState<ReadonlySet<number>>(() => new Set())
  const [recording, setRecording] = useState(false)
  const [progress, setProgress] = useState(0)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const notice = labStore.consumeNotice()
    if (notice) {
      setMessage(notice)
      setTimeout(() => setMessage(''), 3000)
    }
  }, [])

  const liveSteps = state.actions
    .map((action, index) => ({ action, step: index + 1 }))
    .filter(({ action }) => !action.deleted)

  const openRecord = () => {
    const defaults = labStore.getRecordingDefaults()
    setSpeed(defaults.speed)
    setCaptions(defaults.captions)
    setDwellSec(defaults.holdSec)
    setRangeMode('all')
    setStartStep(1)
    setExcludeSteps(new Set())
    setShowRecord(true)
  }

  const recordableCount = liveSteps.filter(({ step }) => {
    if (rangeMode === 'custom' && step < startStep) return false
    if (rangeMode === 'custom' && excludeSteps.has(step)) return false
    return true
  }).length

  const dwellOptions = [...new Set([1, dwellSec, 2, 3, 5])].sort((a, b) => a - b)

  const exportProject = () => {
    const blob = new Blob([labStore.exportData()], { type: 'application/json' })
    downloadBlob(blob, `实验方案-${new Date().toISOString().slice(0, 10)}.lab.json`)
  }

  const importProject = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result))
        const result = labStore.importArchive(data)
        if (!result.ok) {
          alert(result.message ?? '文件格式不正确')
          return
        }
        setMessage(result.message ?? '导入成功')
        setTimeout(() => setMessage(''), 3000)
      } catch {
        alert('文件格式不正确')
      }
    }
    reader.readAsText(file)
  }

  const startRecording = async () => {
    const canvas = canvasRef.current
    if (!canvas) return
    setRecording(true)
    setProgress(0)
    setMessage('正在合成视频…')
    try {
      const result = await recordSession({
        actions: labStore.getAllActions(),
        getStateAt: (step) => labStore.stateAt(step),
        canvas,
        speed,
        captions,
        captionOverrides: labStore.getCaptions(),
        dwellMs: dwellSec * 1000,
        effectDurationsByStep: labStore.effectDurationsByStep(),
        startStep: rangeMode === 'custom' ? startStep : 1,
        excludeSteps: rangeMode === 'custom' ? [...excludeSteps] : [],
        onStep: (step, elapsed) => labStore.syncEffectsForRecord(step, elapsed),
        onProgress: setProgress,
      })
      downloadBlob(result.blob, result.filename)
      setMessage('视频已导出')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : '导出失败')
    } finally {
      labStore.refreshEffects()
      setRecording(false)
      setTimeout(() => setMessage(''), 3000)
    }
  }

  const toggleExclude = (step: number) => {
    setExcludeSteps((prev) => {
      const next = new Set(prev)
      if (next.has(step)) next.delete(step)
      else next.add(step)
      return next
    })
  }

  return (
    <>
      <header className="toolbar">
        <div className="brand">
          <span className="brand-mark">◈</span>
          <div>
            <div className="brand-name">虚拟生物实验台</div>
            <div className="brand-sub">模拟真实实验过程 · 教学录制</div>
          </div>
        </div>
        <div className="toolbar-actions">
          <span className="stat">{state.instances.length} 件器材 · {state.actions.length} 步操作</span>
          <button className="btn ghost" onClick={() => labStore.undo()}>撤销</button>
          <button className="btn ghost" onClick={() => labStore.redo()}>重做</button>
          <button className="btn ghost" onClick={() => { if (confirm('清空全部实验？此操作不可撤销')) labStore.clear() }}>清空</button>
          <button className="btn ghost" onClick={exportProject}>导出方案</button>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>导入方案</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) importProject(f); e.target.value = '' }}
          />
          <button className="btn ghost" onClick={() => setShowRules(true)}>规则</button>
          <button className="btn primary" onClick={openRecord} disabled={!canRecord()}>
            录制教学视频
          </button>
        </div>
      </header>

      {message && <div className="toast">{message}</div>}

      {showRules && <RulesPanel onClose={() => setShowRules(false)} />}

      {showRecord && (
        <div className="modal-backdrop" onClick={() => !recording && setShowRecord(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">录制操作教学视频</div>
            <p className="modal-desc">
              系统会按时间线自动回放你的操作并合成视频；可选起点与排除步，只影响本次导出。
            </p>
            <div className="modal-row">
              <label>范围</label>
              <label className="hint">
                <input
                  type="radio"
                  name="rec-range"
                  checked={rangeMode === 'all'}
                  onChange={() => setRangeMode('all')}
                />
                {' '}全部步骤
              </label>
              <label className="hint">
                <input
                  type="radio"
                  name="rec-range"
                  checked={rangeMode === 'custom'}
                  onChange={() => setRangeMode('custom')}
                />
                {' '}自定义
              </label>
            </div>
            {rangeMode === 'custom' && (
              <>
                <div className="modal-row">
                  <label htmlFor="rec-start">从第几步</label>
                  <input
                    id="rec-start"
                    type="number"
                    min={1}
                    max={Math.max(1, state.actions.length)}
                    value={startStep}
                    onChange={(e) => {
                      const n = Number(e.target.value)
                      if (Number.isFinite(n)) setStartStep(Math.max(1, Math.min(state.actions.length || 1, Math.floor(n))))
                    }}
                    aria-label="起始步"
                  />
                  <span className="hint">步开始（含）</span>
                </div>
                <div className="modal-row rec-exclude">
                  <label>排除步骤</label>
                  <div className="rec-exclude-list" role="group" aria-label="排除步骤">
                    {liveSteps.map(({ action, step }) => (
                      <label key={action.id} className="hint rec-exclude-item">
                        <input
                          type="checkbox"
                          aria-label={`排除第${step}步`}
                          checked={excludeSteps.has(step)}
                          onChange={() => toggleExclude(step)}
                        />
                        {' '}{step}
                      </label>
                    ))}
                    {liveSteps.length === 0 && <span className="hint">无可选步骤</span>}
                  </div>
                </div>
              </>
            )}
            <div className="modal-row">
              <label>回放速度</label>
              <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="回放速度">
                <option value={0.5}>0.5× 慢速讲解</option>
                <option value={1}>1× 正常</option>
                <option value={2}>2× 快速</option>
                <option value={4}>4× 极速</option>
              </select>
            </div>
            <div className="modal-row">
              <label>步骤字幕</label>
              <input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />
              <span className="hint">在画面下方显示当前操作说明</span>
            </div>
            <div className="modal-row">
              <label>每步停留</label>
              <select
                value={dwellSec}
                onChange={(e) => setDwellSec(Number(e.target.value))}
                aria-label="每步停留秒数"
              >
                {dwellOptions.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec} 秒{sec === 2 ? '（默认）' : ''}
                  </option>
                ))}
              </select>
              <span className="hint">默认取 config 的 holdSec</span>
            </div>
            {recording && (
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
                <span>{Math.round(progress * 100)}%</span>
              </div>
            )}
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setShowRecord(false)} disabled={recording}>取消</button>
              <button
                className="btn primary"
                onClick={startRecording}
                disabled={recording || recordableCount === 0}
              >
                {recording ? '合成中…' : '开始录制并导出'}
              </button>
            </div>
            {recordableCount === 0 && (
              <div className="modal-hint">
                {liveSteps.length === 0 ? '先做几步实验才能录制' : '当前范围没有可录制的步骤'}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
