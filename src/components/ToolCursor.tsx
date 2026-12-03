import { ITEM_MAP } from '../data/items'
import { mixHexColors } from '../domain/color'
import {
  activePipette,
  currentHeld,
  toolLabel,
  type Session,
} from '../interaction/toolSession'

interface Props {
  session: Session
  x: number
  y: number
}

function heldColor(session: Session): string | null {
  const held = currentHeld(session)
  if (!held) return null
  const entries = held.contents
    .map((part) => {
      const def = ITEM_MAP[part.reagentId]
      return def ? { color: def.color, weight: Math.max(0.01, part.volumeUl) } : null
    })
    .filter((entry): entry is { color: string; weight: number } => entry !== null)
  if (entries.length === 0) {
    const def = held.reagentId ? ITEM_MAP[held.reagentId] : undefined
    return def?.color ?? '#cfe6f2'
  }
  return mixHexColors(entries)
}

/**
 * 跟随鼠标的工具模型（spec 5.4、S3-01 的「光标形态」）。
 * 第 4 步再换成随真实比例与光照的拟真绘制；本步先保证能看出手里拿的是什么、枪头里是什么颜色。
 */
export function ToolCursor({ session, x, y }: Props) {
  // 只在真的持有液体时显示液体颜色；排空后不染色（D-75）。
  // 「使用中」的区分靠变暗外观 + 浮动提示里的溶液名标记。
  const color = heldColor(session)
  const pipette = activePipette(session)
  const hasTip = session.tool !== 'pipette' || pipette.tip !== 'none'
  const tipUsed = session.tool === 'pipette'
    && (pipette.tip === 'inUse' || pipette.tip === 'used')
  const tipColor = color

  if (session.tool === 'pipette') {
    return (
      <div className="tool-cursor" style={{ left: x, top: y }} aria-hidden="true">
        <div className="grip-body">
          <div className="grip-plunger" />
          <div className="grip-body-main" />
          <div className="grip-window" />
          <div className="grip-eject" />
        </div>
        {hasTip ? (
          <div
            className={tipUsed ? 'grip-tip used' : 'grip-tip'}
            style={tipColor ? { background: tipColor } : undefined}
          >
            <span className="grip-liquid" style={tipColor ? { background: tipColor } : undefined} />
          </div>
        ) : (
          <div className="grip-tip empty" />
        )}
      </div>
    )
  }

  if (session.tool === 'serological') {
    const seroUsed = session.serological.state === 'inUse' || session.serological.state === 'used'
    return (
      <div className="tool-cursor" style={{ left: x, top: y }} aria-hidden="true">
        <div className="sero-body">
          {/* 一次性血清移液管：细长管 + 顶端棉塞色环，非胶头滴管（US-60） */}
          <div className="sero-plug" />
          <div className={seroUsed ? 'sero-tube used' : 'sero-tube'}>
            <span className="sero-grad" />
            <span className="sero-liquid" style={color ? { background: color } : undefined} />
          </div>
        </div>
      </div>
    )
  }

  if (session.tool === 'syringe') {
    return (
      <div className="tool-cursor" style={{ left: x, top: y }} aria-hidden="true">
        <div className="syringe-body">
          <div className="syringe-plunger" />
          <div className="syringe-barrel">
            <span className="syringe-liquid" style={color ? { background: color } : undefined} />
          </div>
          <div className="syringe-needle" />
          {session.syringe.filter !== 'none' && <div className="syringe-filter" />}
        </div>
      </div>
    )
  }

  const glyph: Record<string, string> = {
    pour: '↘',
    open: '⌒',
    label: '🏷',
    discard: '🗑',
  }
  return (
    <div className="tool-cursor" style={{ left: x + 12, top: y + 12 }} aria-hidden="true">
      <div className="cursor-badge" title={toolLabel(session.tool)}>{glyph[session.tool] ?? '•'}</div>
    </div>
  )
}
