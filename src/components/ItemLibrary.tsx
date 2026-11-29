import { useMemo, useState } from 'react'
import type { ItemCategory } from '../types'
import type { ReagentDef } from '../domain/types'
import { CATEGORY_LABELS, ITEMS } from '../data/items'
import { labStore, useLabState } from '../engine/store'
import { ReagentEditor } from './ReagentEditor'

interface Props {
  onDragStartItem: (itemId: string) => void
  onDragEndItem: () => void
  onQuickAdd: (itemId: string) => void
}

const CATEGORIES: (ItemCategory | 'all')[] = ['all', 'consumable', 'equipment', 'reagent']

function ItemGlyph({ category }: { category: ItemCategory }) {
  if (category === 'reagent') {
    return (
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
        <rect x="11" y="4" width="10" height="4" rx="1.5" fill="#7d94a4" />
        <rect x="8" y="8" width="16" height="20" rx="3" fill="#9fb8c8" opacity="0.4" />
        <rect x="9" y="16" width="14" height="11" rx="2" fill="#d9c98a" opacity="0.75" />
        <rect x="10" y="9" width="3" height="14" rx="1.5" fill="#fff" opacity="0.3" />
      </svg>
    )
  }
  if (category === 'equipment') {
    return (
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
        <rect x="4" y="14" width="24" height="14" rx="3" fill="#667f91" />
        <rect x="7" y="8" width="18" height="7" rx="2" fill="#91a9b9" />
        <circle cx="11" cy="22" r="2.5" fill="#7fe3c0" />
        <rect x="16" y="20" width="9" height="5" rx="1" fill="#162730" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
      <path d="M12 5h8v9l6 13a2 2 0 0 1-2 3H8a2 2 0 0 1-2-3l6-13z" fill="#a9ccdd" opacity="0.35" stroke="#cfe6f2" strokeWidth="1.2" />
      <path d="M8.5 23h15l2 4H6.5z" fill="#b9c98a" opacity="0.7" />
    </svg>
  )
}

/**
 * 器材库（spec 5.2⑥、US-01/03～05）：
 * 条目来自内容包派生目录；自定义试剂带编辑/删除入口，内置试剂不显示删除。
 * 订阅 store：保存/删除试剂后即时刷新（US-04 同步）。
 */
export function ItemLibrary({ onDragStartItem, onDragEndItem, onQuickAdd }: Props) {
  // 订阅 store：保存/删除试剂后重渲染；state 进 useMemo 依赖以刷新目录（US-04 同步）。
  const state = useLabState()
  const [category, setCategory] = useState<ItemCategory | 'all'>('all')
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const [editor, setEditor] = useState<{ open: boolean; editing: ReagentDef | null }>({ open: false, editing: null })

  const filtered = useMemo(() => ITEMS.filter((item) => {
    // 第 3 步起，移液枪和枪头盒从左侧工具条 / 取用点进入，不再作为台面器材拖放。
    if (item.visual === 'pipette' || item.visual === 'tipbox') return false
    const matchCategory = category === 'all' || item.category === category
    const q = query.trim().toLowerCase()
    const matchQuery = !q || item.name.toLowerCase().includes(q) || item.shortName.toLowerCase().includes(q)
    return matchCategory && matchQuery
  }), [category, query, state])

  const startEdit = (itemId: string) => {
    const reagent = labStore.customReagents().find((item) => item.id === itemId)
    if (reagent) setEditor({ open: true, editing: reagent })
  }

  const removeReagent = (itemId: string, displayName: string) => {
    const usage = labStore.reagentUsageCount(itemId)
    const warning = usage > 0 ? `该试剂正被台上的 ${usage} 处内容物引用，删除后将显示为「未知试剂」。` : ''
    if (!window.confirm(`删除自定义试剂「${displayName}」？${warning}`)) return
    const result = labStore.deleteCustomReagent(itemId)
    if (!result.ok) window.alert(result.message)
  }

  return (
    <aside
      className="library panel"
      data-collapsed={collapsed ? 'true' : 'false'}
      style={collapsed ? { width: 52, minWidth: 52, padding: '10px 6px' } : undefined}
    >
      <div className="panel-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        {!collapsed && <span>器材库</span>}
        <button
          className="btn ghost"
          style={{ marginLeft: collapsed ? 'auto' : 0, fontSize: 14, padding: '2px 8px' }}
          aria-label={collapsed ? '展开器材库' : '收起器材库'}
          title={collapsed ? '展开器材库' : '收起器材库'}
          onClick={() => setCollapsed((value) => !value)}
        >
          {collapsed ? '»' : '«'}
        </button>
        {!collapsed && (
          <button
            className="btn primary"
            style={{ fontSize: 12, padding: '3px 10px' }}
            onClick={() => setEditor({ open: true, editing: null })}
          >
            ＋ 新建试剂
          </button>
        )}
      </div>
      {!collapsed && (
        <>
          <input
            className="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索器材 / 试剂…"
            aria-label="搜索器材"
          />
          <div className="category-tabs">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                className={category === c ? 'tab active' : 'tab'}
                onClick={() => setCategory(c)}
              >
                {c === 'all' ? '全部' : CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>
          <div className="item-list">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="item-card"
                role="button"
                tabIndex={0}
                aria-label={`${item.shortName}，回车快速放置`}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', item.id)
                  e.dataTransfer.effectAllowed = 'copy'
                  onDragStartItem(item.id)
                }}
                onDragEnd={onDragEndItem}
                onDoubleClick={() => onQuickAdd(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onQuickAdd(item.id)
                  }
                }}
                title={item.desc}
              >
                <div className="item-glyph"><ItemGlyph category={item.category} /></div>
                <div className="item-info">
                  <div className="item-name">{item.shortName}</div>
                  <div className="item-meta">
                    {item.capacity ? `${item.capacity} ${item.unit ?? ''}` : CATEGORY_LABELS[item.category]}
                  </div>
                </div>
                {item.category === 'reagent' && item.source === 'custom' && (
                  <div
                    className="item-ops"
                    style={{ display: 'flex', gap: 4, marginLeft: 'auto' }}
                    onDragStart={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                  >
                    <button
                      className="btn tiny"
                      title="编辑"
                      onClick={(e) => { e.stopPropagation(); startEdit(item.id) }}
                    >
                      编辑
                    </button>
                    <button
                      className="btn tiny"
                      title="删除"
                      onClick={(e) => { e.stopPropagation(); removeReagent(item.id, item.shortName) }}
                    >
                      删
                    </button>
                  </div>
                )}
              </div>
            ))}
            {filtered.length === 0 && <div className="empty-hint">没有匹配的器材</div>}
          </div>
          <div className="library-foot">拖到实验台，或双击快速放置</div>
        </>
      )}

      {editor.open && (
        <ReagentEditor
          editing={editor.editing}
          onClose={() => setEditor({ open: false, editing: null })}
        />
      )}
    </aside>
  )
}
