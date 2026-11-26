import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import type { ContentPackIndex } from '../domain/types'
import { formatVolume } from '../domain/units'
import {
  activePipette,
  currentHeld,
  requestedUl,
  toolLabel,
  type Session,
} from '../interaction/toolSession'

interface Props {
  session: Session
  index: ContentPackIndex
  x: number
  y: number
  onRange: (valueUl: number) => void
  onVolume: (valueUl: number) => void
  onDiscardTool: () => void
}

export function FloatingHint({
  session, index, x, y, onRange, onVolume, onDiscardTool,
}: Props) {
  const held = currentHeld(session)
  const pipette = activePipette(session)
  const pipetteDef = index.tools.get(pipette.id)
  const serological = session.serological
  const syringe = session.syringe
  const title = session.tool === 'pipette'
    ? `移液枪 · ${pipetteDef?.shortName ?? pipette.id}`
    : toolLabel(session.tool)

  const tipText = session.tool === 'pipette'
    ? pipette.tip === 'new' ? '新'
      : pipette.tip === 'inUse' ? `使用中 · ${pipette.mark?.solutionLabel ?? '溶液'}`
        : pipette.tip === 'used' ? '已使用' : '未装'
    : ''

  const inputValue = session.tool === 'pipette'
    ? pipette.rangeUl
    : session.tool === 'serological' ? serological.volumeUl : syringe.volumeUl
  const inputMin = session.tool === 'pipette'
    ? pipetteDef?.rangeUl[0] ?? 2
    : session.tool === 'serological' ? 100 : 1000
  const inputMax = session.tool === 'pipette'
    ? pipetteDef?.rangeUl[1] ?? 1000
    : session.tool === 'serological' ? 10000 : 10000
  const canInput = session.tool === 'pipette' || session.tool === 'serological' || session.tool === 'syringe'
  const [draft, setDraft] = useState(String(inputValue))

  useEffect(() => {
    setDraft(String(inputValue))
  }, [inputValue, session.tool, session.activePipetteId])

  const commit = () => {
    const value = Number(draft)
    if (Number.isFinite(value) && value > 0) {
      flushSync(() => {
        if (session.tool === 'pipette') onRange(value)
        else onVolume(value)
      })
    } else {
      setDraft(String(inputValue))
    }
  }

  if (session.tool === 'select') return null

  return (
    <div className="floating-hint" style={{ left: x + 16, top: y + 16 }} role="status">
      <div className="hint-title">{title}</div>
      {session.tool === 'pipette' && (
        <div className="hint-line">枪头：{tipText} · 量程 {requestedUl(session)} μL</div>
      )}
      {session.tool === 'serological' && (
        <div className="hint-line">
          移液管：{serological.state === 'new' ? '全新'
            : serological.state === 'inUse' ? `使用中 · ${serological.mark?.solutionLabel ?? '溶液'}`
              : serological.state === 'used' ? '已使用' : '未取'}
          {' · '}取液量 {formatVolume(serological.volumeUl)}
        </div>
      )}
      {session.tool === 'syringe' && (
        <div className="hint-line">
          注射器：{syringe.state === 'new' ? '全新' : syringe.state === 'used' ? '已使用' : '未取'}
          {' · '}滤器：{syringe.filter === 'new' ? '已装' : syringe.filter === 'used' ? '已使用' : '未装'}
        </div>
      )}
      {held && (
        <div className="hint-line held">
          内含 {formatVolume(held.volumeUl)} · 点击目标容器排液
        </div>
      )}
      {!held && (session.tool === 'pipette' || session.tool === 'serological' || session.tool === 'syringe') && (
        <div className="hint-line muted">点击源容器吸液</div>
      )}
      {session.tool === 'pour' && (
        <div className="hint-line">
          {session.pourSourceUid ? `正在倾倒 ${formatVolume(session.pourVolumeUl)} · 按住目标容器` : '先点击源容器拿起'}
        </div>
      )}
      {session.tool === 'open' && <div className="hint-line muted">点击容器开盖/盖盖；双击也可以</div>}
      {session.tool === 'label' && <div className="hint-line muted">点击容器写标签</div>}
      {session.tool === 'discard' && <div className="hint-line muted">点击要丢弃的器材或液体</div>}

      {canInput && (
        <div className="hint-row">
          <input
            type="number"
            min={inputMin}
            max={inputMax}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { commit(); (e.target as HTMLInputElement).blur() }
            }}
            aria-label={session.tool === 'pipette' ? '量程' : '取液量'}
          />
          <span>{session.tool === 'pipette' ? 'μL 量程' : 'μL'}</span>
        </div>
      )}

      {session.tool === 'pipette' && (
        <div className="hint-row">
          <button className="btn tiny ghost" onClick={onDiscardTool}>退枪头</button>
          <span className="hint-note">滚轮调量程</span>
        </div>
      )}
      {(session.tool === 'serological' || session.tool === 'syringe')
        && (session.tool === 'serological' ? serological.state : syringe.state) !== 'none' && (
        <div className="hint-row">
          <button className="btn tiny ghost" onClick={onDiscardTool}>弃去</button>
          <span className="hint-note">点弃去区也可弃去</span>
        </div>
      )}
      {session.message && <div className="hint-message">{session.message}</div>}
    </div>
  )
}
