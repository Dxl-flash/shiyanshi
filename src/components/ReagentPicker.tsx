import { useEffect, useMemo, useRef, useState } from 'react'
import { copyToClipboard } from '../engine/store'

/** 可搜索试剂选择器要展示的最小字段（内置/自定义试剂均满足）。 */
export interface ReagentOption {
  id: string
  name: string
  shortName?: string
}

/** 统一显示「名称（id）」；名称缺失或与 id 相同时退回 id。 */
export function formatReagentLabel(option: ReagentOption): string {
  return option.name && option.name !== option.id ? `${option.name}（${option.id}）` : option.id
}

interface PickerProps {
  options: ReagentOption[]
  /** 当前选中的试剂 id。 */
  selected: string[]
  /** 选择变化回调；单选时最多一个元素。 */
  onChange: (ids: string[]) => void
  /** 默认单选。 */
  multiple?: boolean
  /** 区分同一表单内多个选择器（用于无障碍标签与测试）。 */
  ariaLabel: string
  placeholder?: string
  disabled?: boolean
}

/**
 * 统一试剂选择器（US-55 规则编辑器）：
 * 选项来自内置 + 当前存档自建试剂，显示「名称（id）」；
 * 支持搜索、多选/单选、回车添加，以及手动输入任意 id（兼容旧规则/未知试剂）。
 */
export function ReagentPicker({
  options, selected, onChange, multiple = false, ariaLabel, placeholder, disabled,
}: PickerProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const byId = useMemo(() => new Map(options.map((item) => [item.id, item])), [options])

  const labelOf = (id: string): string => {
    const option = byId.get(id)
    return option ? formatReagentLabel(option) : id
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((item) =>
      item.id.toLowerCase().includes(q)
      || item.name.toLowerCase().includes(q)
      || (item.shortName ?? '').toLowerCase().includes(q),
    )
  }, [options, query])

  const toggle = (id: string) => {
    if (selected.includes(id)) {
      onChange(selected.filter((item) => item !== id))
    } else {
      onChange(multiple ? [...selected, id] : [id])
    }
    setQuery('')
    if (!multiple) setOpen(false)
  }

  const addManual = () => {
    const raw = query.trim()
    if (!raw) return
    const parts = multiple ? raw.split(/[,，\s]+/).map((part) => part.trim()).filter(Boolean) : [raw]
    if (parts.length === 0) return
    const ids = parts.map((part) => options.find((item) => item.id === part || item.name === part)?.id ?? part)
    if (multiple) {
      const next = [...selected]
      for (const id of ids) if (!next.includes(id)) next.push(id)
      onChange(next)
    } else {
      onChange([ids[0]])
    }
    setQuery('')
    if (!multiple) setOpen(false)
  }

  // 点击选择器外部时收起菜单（输入框失焦本身不关，避免测试/键盘操作误关）。
  useEffect(() => {
    if (!open) return
    const handleOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  const q = query.trim()
  const exactMatch = options.some((item) => item.id === q || item.name === q)
  const showManual = q.length > 0 && (!exactMatch || q.includes(',') || q.includes('，'))

  return (
    <div className="reagent-picker" role="group" aria-label={ariaLabel} ref={rootRef}>
      {selected.length > 0 && (
        <div className="reagent-chips">
          {selected.map((id) => (
            <span key={id} className="reagent-chip" title={labelOf(id)}>
              <span className="reagent-chip-label">{labelOf(id)}</span>
              <button
                type="button"
                className="reagent-chip-remove"
                aria-label={`移除 ${id}`}
                disabled={disabled}
                onClick={() => toggle(id)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        className="search reagent-picker-input"
        value={query}
        disabled={disabled}
        aria-label={`${ariaLabel}，搜索`}
        placeholder={placeholder ?? '搜索名称或 id，回车添加'}
        onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            if (q) addManual()
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      {open && !disabled && (
        <div className="reagent-picker-menu" role="listbox" aria-label={`${ariaLabel}，选项`}>
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={selected.includes(item.id)}
              className={selected.includes(item.id) ? 'reagent-option selected' : 'reagent-option'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggle(item.id)}
            >
              {formatReagentLabel(item)}
            </button>
          ))}
          {filtered.length === 0 && !showManual && <div className="empty-hint">没有匹配的试剂</div>}
          {showManual && (
            <button
              type="button"
              role="option"
              aria-selected={false}
              className="reagent-option manual"
              onMouseDown={(e) => e.preventDefault()}
              onClick={addManual}
            >
              使用自定义 id「{q}」
            </button>
          )}
          {!q && filtered.length > 0 && (
            <div className="reagent-picker-tip">可搜索名称或 id；列表没有的可手动输入后回车</div>
          )}
        </div>
      )}
    </div>
  )
}

/** 显示试剂/规则 id 并支持一键复制（器材库、试剂编辑器、规则列表共用）。 */
export function CopyIdButton({ id, className }: { id: string; className?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const ok = await copyToClipboard(id)
    if (!ok) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1200)
  }
  return (
    <button
      type="button"
      className={className ? `btn tiny copy-id ${className}` : 'btn tiny copy-id'}
      title={`复制 id：${id}`}
      aria-label={`复制 id ${id}`}
      onClick={(e) => { e.stopPropagation(); void copy() }}
    >
      {copied ? '已复制' : '复制 id'}
    </button>
  )
}