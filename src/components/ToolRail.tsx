import type { ContentPackIndex } from '../domain/types'
import {
  activePipette,
  pipetteIds,
  toolLabel,
  type Session,
  type ToolId,
} from '../interaction/toolSession'

interface Props {
  session: Session
  index: ContentPackIndex
  disabled: boolean
  onTool: (tool: ToolId) => void
  onPipette: (id: string) => void
  onTakeTip: () => void
  onTakeSerological: () => void
  onTakeSyringe: () => void
  onTakeFilter: () => void
}

const TOOLS: { id: ToolId; glyph: string }[] = [
  { id: 'select', glyph: '↖' },
  { id: 'pipette', glyph: '⇣' },
  { id: 'serological', glyph: '┃' },
  { id: 'syringe', glyph: '⌁' },
  { id: 'pour', glyph: '↘' },
  { id: 'open', glyph: '⌒' },
  { id: 'label', glyph: '🏷' },
  { id: 'discard', glyph: '🗑' },
]

export function ToolBar({
  session, index, disabled, onTool, onPipette,
  onTakeTip, onTakeSerological, onTakeSyringe, onTakeFilter,
}: Props) {
  const pipettes = pipetteIds(index)
  const active = activePipette(session)
  const canTakeTip = session.tool === 'pipette' && active.tip !== 'new'
  return (
    <aside className="toolrail panel" aria-label="场景工具">
      <div className="toolrail-title">工具</div>
      <div className="toolrail-list">
        {TOOLS.map((tool) => (
          <button
            key={tool.id}
            className={session.tool === tool.id ? 'tool-btn active' : 'tool-btn'}
            onClick={() => onTool(tool.id)}
            disabled={disabled}
            title={toolLabel(tool.id)}
            aria-label={toolLabel(tool.id)}
          >
            <span className="tool-glyph" aria-hidden="true">{tool.glyph}</span>
            <span className="tool-name">{toolLabel(tool.id)}</span>
          </button>
        ))}
      </div>

      {session.tool === 'pipette' && (
        <div className="toolrail-section">
          <div className="toolrail-sub">移液枪</div>
          {pipettes.map((id) => {
            const def = index.tools.get(id)
            const slot = session.pipettes[id]
            const state = slot?.tip === 'new' ? '新枪头' : slot?.tip === 'used' ? '已使用' : '未装枪头'
            return (
              <button
                key={id}
                className={session.activePipetteId === id ? 'tool-mini active' : 'tool-mini'}
                onClick={() => onPipette(id)}
                disabled={disabled}
                title={`${def?.name ?? id} · ${state}`}
              >
                {def?.shortName ?? id}
                <span className={slot?.tip === 'used' ? 'tip-dot used' : 'tip-dot'} />
              </button>
            )
          })}
        </div>
      )}

      <div className="toolrail-section">
        <div className="toolrail-sub">取用点</div>
        <button className="tool-consume" onClick={onTakeTip} disabled={disabled || !canTakeTip} title="取一支新枪头">
          枪头盒
        </button>
        <button className="tool-consume" onClick={onTakeSerological} disabled={disabled} title="取一支新移液管">
          移液管盒
        </button>
        <button className="tool-consume" onClick={onTakeSyringe} disabled={disabled} title="取一支新注射器">
          注射器
        </button>
        <button className="tool-consume" onClick={onTakeFilter} disabled={disabled || session.tool !== 'syringe'} title="装上新滤器">
          滤器盒
        </button>
      </div>
    </aside>
  )
}
