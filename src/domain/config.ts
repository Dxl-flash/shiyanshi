import { DEFAULT_CONFIG, type RuntimeConfig } from './types'

/**
 * 全局配置（data-formats 4、D-51、BR-20）。
 *
 * 首版只有两项；缺失或非法时用默认值并提示，不阻断实验。
 */

export interface ConfigLoadResult {
  config: RuntimeConfig
  errors: string[]
}

export function loadConfig(raw: unknown): ConfigLoadResult {
  const errors: string[] = []
  if (typeof raw !== 'object' || raw === null) {
    return { config: { ...DEFAULT_CONFIG }, errors: ['配置不是对象，已使用默认值'] }
  }
  const record = raw as Record<string, unknown>
  const config = { ...DEFAULT_CONFIG }

  if (record.constraintMode === 'block' || record.constraintMode === 'warn' || record.constraintMode === 'off') {
    config.constraintMode = record.constraintMode
  } else {
    errors.push('constraintMode 不合法，已使用默认值')
  }

  if (record.overflowPolicy === 'partial' || record.overflowPolicy === 'block' || record.overflowPolicy === 'overflow') {
    config.overflowPolicy = record.overflowPolicy
  } else {
    errors.push('overflowPolicy 不合法，已使用默认值')
  }

  return { config, errors }
}
