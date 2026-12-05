import { invoke } from '@tauri-apps/api/core'
import { normalizeCols } from '../lib/grid'
import type { ThemeFile } from '../theme/types'

export type ColorMode = 'system' | 'light' | 'dark'

export interface Settings {
  $version: 1
  general: {
    language: 'zh-CN'
    colorMode: ColorMode
    themeId: string
    closePanel: 'hide' | 'quit'
    themes: ThemeFile[]
    currentTheme: ThemeFile | null
    themeDirty: boolean
  }
  pet: {
    scale: number
    alwaysOnTop: boolean
    idleRotateMs: [number, number]
    positionMode: 'remember' | 'default' | 'per-monitor'
    clickThrough: boolean
  }
  panel: {
    cardOpacity: number
    showCardTitle: boolean
    /** 面板列数，4–12；合并时归一化，界面输入再钳一次 */
    cols: number
  }
  plugins: {
    disabled: string[]
  }
}

export type SettingsPatch = {
  general?: Partial<Settings['general']>
  pet?: Partial<Settings['pet']>
  panel?: Partial<Settings['panel']>
  plugins?: Partial<Settings['plugins']>
}

/**
 * 默认值只在**这里**维护一份（Rust 那边不知道默认值，只负责读写文件）：
 * 两处维护同一张表，早晚会漂。
 */
export const DEFAULT_SETTINGS: Settings = {
  $version: 1,
  general: {
    language: 'zh-CN',
    colorMode: 'system',
    themeId: 'default',
    closePanel: 'hide',
    themes: [],
    currentTheme: null,
    themeDirty: false,
  },
  pet: {
    scale: 1,
    alwaysOnTop: true,
    idleRotateMs: [8000, 15000],
    positionMode: 'remember',
    clickThrough: false,
  },
  panel: {
    cardOpacity: 1,
    showCardTitle: true,
    cols: 8,
  },
  plugins: {
    disabled: [],
  },
}

type Invoker = (command: string, args?: unknown) => Promise<unknown>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 缺的补默认值，多的原样留着（将来加字段时旧版本不会把它删掉） */
function mergeRecord(raw: Record<string, unknown>, defaults: Record<string, unknown>): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...raw }
  for (const [key, defaultValue] of Object.entries(defaults)) {
    const current = merged[key]
    if (isRecord(current) && isRecord(defaultValue)) {
      merged[key] = mergeRecord(current, defaultValue)
    } else if (current === undefined) {
      // 数组要整份替换，深拷贝避免调用方改到默认值
      merged[key] = Array.isArray(defaultValue) ? [...defaultValue] : defaultValue
    }
  }
  return merged
}

export function mergeSettings(raw: unknown): Settings {
  let parsed = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return structuredClone(DEFAULT_SETTINGS)
    }
  }
  if (!isRecord(parsed)) return structuredClone(DEFAULT_SETTINGS)
  const merged = mergeRecord(parsed, DEFAULT_SETTINGS as unknown as Record<string, unknown>)
  // 手工改过 / 旧版本写坏的 settings.json 可能把 general 弄成非对象：
  // 主题库只接受数组、当前快照只接受对象，否则设置页读主题时直接崩。
  if (!isRecord(merged.general)) merged.general = structuredClone(DEFAULT_SETTINGS.general)
  const general = merged.general as Record<string, unknown>
  general.themes = Array.isArray(general.themes)
    ? general.themes.filter((theme) => isRecord(theme) && typeof theme.id === 'string')
    : []
  if (!isRecord(general.currentTheme)) general.currentTheme = null
  // panel 被手改成非对象时整组回落：直接 cast 会让 cols 读到 undefined
  if (!isRecord(merged.panel)) merged.panel = structuredClone(DEFAULT_SETTINGS.panel)
  const panel = merged.panel as Record<string, unknown>
  panel.cols = normalizeCols(panel.cols)
  return merged as unknown as Settings
}

export async function loadSettings(invokeFn: Invoker = invoke as Invoker): Promise<Settings> {
  try {
    return mergeSettings(await invokeFn('load_settings'))
  } catch (err) {
    // 读不到就用默认值：设置读不出来不该挡启动
    console.warn('[settings] 读取失败，使用默认设置', err)
    return structuredClone(DEFAULT_SETTINGS)
  }
}

export async function saveSettings(
  next: Settings,
  invokeFn: Invoker = invoke as Invoker
): Promise<void> {
  try {
    JSON.stringify(next)
  } catch (err) {
    throw new Error(`设置无法序列化：${String(err)}`)
  }
  await invokeFn('save_settings', { settings: next })
}
