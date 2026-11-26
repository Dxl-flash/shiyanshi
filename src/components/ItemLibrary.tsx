import { useMemo, useState } from 'react'
import type { ItemCategory } from '../types'
import { CATEGORY_LABELS, ITEMS } from '../data/items'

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

export function ItemLibrary({ onDragStartItem, onDragEndItem, onQuickAdd }: Props) {
  const [category, setCategory] = useState<ItemCategory | 'all'>('all')
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => ITEMS.filter((item) => {
    // 第 3 步起，移液枪和枪头盒从左侧工具条 / 取用点进入，不再作为台面器材拖放。
    if (item.visual === 'pipette' || item.visual === 'tipbox') return false
    const matchCategory = category === 'all' || item.category === category
    const q = query.trim().toLowerCase()
    const matchQuery = !q || item.name.toLowerCase().includes(q) || item.shortName.toLowerCase().includes(q)
    return matchCategory && matchQuery
  }), [category, query])

  return (
    <aside className="library panel">
      <div className="panel-title">器材库</div>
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
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', item.id)
              e.dataTransfer.effectAllowed = 'copy'
              onDragStartItem(item.id)
            }}
            onDragEnd={onDragEndItem}
            onDoubleClick={() => onQuickAdd(item.id)}
            title={item.desc}
          >
            <div className="item-glyph"><ItemGlyph category={item.category} /></div>
            <div className="item-info">
              <div className="item-name">{item.shortName}</div>
              <div className="item-meta">
                {item.capacity ? `${item.capacity} ${item.unit ?? ''}` : CATEGORY_LABELS[item.category]}
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <div className="empty-hint">没有匹配的器材</div>}
      </div>
      <div className="library-foot">拖到实验台，或双击快速放置</div>
    </aside>
  )
}
