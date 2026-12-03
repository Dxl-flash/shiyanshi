import { DEFAULT_CONFIG, DEFAULT_RECORDING, type RecordingDefaults, type RuntimeConfig } from './types'

/**
 * 全局配置（data-formats 4、D-51、BR-20）。
 *
 * 约束/超容量两项写入存档（BR-10）；`recording.*` 只作录制弹窗默认值（US-64）。
 * 缺失或非法时用默认值并提示，不阻断实验。
 */

export interface ConfigLoadResult {
  config: RuntimeConfig
  errors: string[]
}

function parseRecording(raw: unknown, errors: string[]): RecordingDefaults {
  const result = { ...DEFAULT_RECORDING }
  if (raw === undefined || raw === null) return result
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push('recording 不是对象，已使用默认值')
    return result
  }
  const record = raw as Record<string, unknown>
  if (typeof record.speed === 'number' && Number.isFinite(record.speed) && record.speed >= 0.5 && record.speed <= 4) {
    result.speed = record.speed
  } else if (record.speed !== undefined) {
    errors.push('recording.speed 不合法，已使用默认值')
  }
  if (typeof record.holdSec === 'number' && Number.isFinite(record.holdSec) && record.holdSec >= 0) {
    result.holdSec = record.holdSec
  } else if (record.holdSec !== undefined) {
    errors.push('recording.holdSec 不合法，已使用默认值')
  }
  if (typeof record.captions === 'boolean') {
    result.captions = record.captions
  } else if (record.captions !== undefined) {
    errors.push('recording.captions 不合法，已使用默认值')
  }
  return result
}

export function loadConfig(raw: unknown): ConfigLoadResult {
  const errors: string[] = []
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      config: { ...DEFAULT_CONFIG, recording: { ...DEFAULT_RECORDING } },
      errors: ['配置不是对象，已使用默认值'],
    }
  }
  const record = raw as Record<string, unknown>
  const config: RuntimeConfig = {
    constraintMode: DEFAULT_CONFIG.constraintMode,
    overflowPolicy: DEFAULT_CONFIG.overflowPolicy,
  }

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

  config.recording = parseRecording(record.recording, errors)
  return { config, errors }
}
