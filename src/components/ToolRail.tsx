import type { ContentPackIndex } from '../domain/types'
import {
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

export function ToolBar({ session, index, disabled, onTool, onPipette }: Props) {
  const pipettes = pipetteIds(index)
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
            const state = slot?.tip === 'new' ? '新枪头'
              : slot?.tip === 'inUse' ? `使用中 · ${slot.mark?.solutionLabel ?? '溶液'}`
                : slot?.tip === 'used' ? '已使用' : '未装枪头'
            const dotClass = slot?.tip === 'inUse' ? 'tip-dot in-use' : slot?.tip === 'used' ? 'tip-dot used' : 'tip-dot'
            return (
              <button
                key={id}
                className={session.activePipetteId === id ? 'tool-mini active' : 'tool-mini'}
                onClick={() => onPipette(id)}
                disabled={disabled}
                title={`${def?.name ?? id} · ${state}`}
              >
                {def?.shortName ?? id}
                <span className={dotClass} title={state} aria-label={state} />
              </button>
            )
          })}
        </div>
      )}
    </aside>
  )
}
