import { useEffect, useRef, useState } from 'react'
import { labStore, useLabState } from '../engine/store'
import { canRecord, downloadBlob, recordSession } from '../recorder/recorder'

interface Props {
  canvasRef: React.RefObject<HTMLCanvasElement>
}

export function Toolbar({ canvasRef }: Props) {
  const state = useLabState()
  const fileRef = useRef<HTMLInputElement>(null)
  const [showRecord, setShowRecord] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [captions, setCaptions] = useState(true)
  const [dwellSec, setDwellSec] = useState(2)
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
          <button className="btn primary" onClick={() => setShowRecord(true)} disabled={!canRecord()}>
            录制教学视频
          </button>
        </div>
      </header>

      {message && <div className="toast">{message}</div>}

      {showRecord && (
        <div className="modal-backdrop" onClick={() => !recording && setShowRecord(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">录制操作教学视频</div>
            <p className="modal-desc">
              系统会按时间线自动回放你的全部操作并合成视频，导出的文件保存在浏览器下载目录。
            </p>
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
              <select value={dwellSec} onChange={(e) => setDwellSec(Number(e.target.value))} aria-label="每步停留秒数">
                <option value={1}>1 秒</option>
                <option value={2}>2 秒（默认）</option>
                <option value={3}>3 秒</option>
                <option value={5}>5 秒</option>
              </select>
              <span className="hint">操作后观众看清结果的时间</span>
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
                disabled={recording || !state.actions.some((a) => !a.deleted)}
              >
                {recording ? '合成中…' : '开始录制并导出'}
              </button>
            </div>
            {!state.actions.some((a) => !a.deleted) && (
              <div className="modal-hint">先做几步实验才能录制</div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
