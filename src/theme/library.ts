import type { Settings } from '../services/settings'
import { generateColors } from './generate'
import { DEFAULT_SEED, isShapeToken } from './tokens'
import type { SchemeName, ThemeFile, ThemeSource } from './types'

export type General = Settings['general']

const BUILTIN_ID = 'default'
const CUSTOM_ID = /^custom-(\d+)$/
const SCHEMES: SchemeName[] = ['light', 'dark']
const SWATCH_TOKENS = ['primary', 'surface', 'surface-container-high', 'on-surface', 'error']

function clone<T>(value: T): T {
  // 不能用 structuredClone：设置里的对象一旦进了 Vue 就是 Proxy，
  // structuredClone(Proxy) 会抛 DataCloneError（WebKit: "The object can not be cloned."）。
  // 主题本来就是要落盘的纯 JSON，走一遍 JSON 既深度复制也能顺手脱掉代理。
  return JSON.parse(JSON.stringify(value)) as T
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTheme(value: unknown): value is ThemeFile {
  return isRecord(value) && typeof value.id === 'string' && isRecord(value.schemes)
}

export function findEntry(general: General, id: string): ThemeFile | undefined {
  if (!Array.isArray(general.themes)) return undefined
  return general.themes.find((theme) => theme.id === id)
}

/** 当前编辑的底稿：没改过就是内置主题（深拷贝，调用方随便改）。 */
export function currentOf(general: General, builtin: ThemeFile): ThemeFile {
  const candidate: unknown = general.currentTheme
  if (!isTheme(candidate)) {
    if (candidate !== null && candidate !== undefined) {
      console.warn('[theme] 当前主题快照结构损坏，已回落默认')
    }
    return clone(builtin)
  }
  return clone(candidate)
}

/** 旧条目没有 source：按 v1 规则从 light.primary 反推，颜色值保持不变。 */
function sourceOf(entry: ThemeFile): ThemeSource {
  if (entry.source) return entry.source
  const primary = entry.schemes?.light?.colors?.primary
  return {
    seed: typeof primary === 'string' && primary !== '' ? primary : DEFAULT_SEED,
    variant: 'tonalSpot',
    contrast: 0,
  }
}

/** 默认主题整份打底，再用条目覆盖——只写几个色的主题也不会露出半边透明界面。 */
export function effectiveOf(entry: ThemeFile, builtin: ThemeFile): ThemeFile {
  const schemes = {} as ThemeFile['schemes']
  for (const scheme of SCHEMES) {
    const own = entry.schemes?.[scheme]
    const colors = isRecord(own) && isRecord(own.colors) ? own.colors : {}
    schemes[scheme] = {
      colors: {
        ...builtin.schemes[scheme].colors,
        ...(colors as Record<string, string>),
      },
    }
  }
  return {
    $version: 2,
    id: entry.id,
    name: entry.name,
    source: sourceOf(entry),
    shape: { ...(builtin.shape ?? {}), ...(entry.shape ?? {}) },
    schemes,
  }
}

export function applyTheme(general: General, id: string, builtin: ThemeFile): General {
  const entry = id === BUILTIN_ID ? undefined : findEntry(general, id)
  if (!entry) {
    return { ...general, themeId: BUILTIN_ID, currentTheme: null, themeDirty: false }
  }
  return {
    ...general,
    themeId: entry.id,
    currentTheme: effectiveOf(entry, builtin),
    themeDirty: false,
  }
}

/** 主题编辑只动 shape：颜色整表由种子色生成（v2），不再逐角色手改。 */
export function updateShape(
  general: General,
  token: string,
  value: string,
  builtin: ThemeFile
): General {
  if (!isShapeToken(token)) return general
  const theme = currentOf(general, builtin)
  theme.shape = { ...(theme.shape ?? {}), [token]: value }
  return { ...general, currentTheme: theme, themeDirty: true }
}

export function resetShape(general: General, token: string, builtin: ThemeFile): General {
  if (!isShapeToken(token)) return general
  const theme = currentOf(general, builtin)
  const fallback = builtin.shape?.[token]
  if (fallback === undefined) delete theme.shape?.[token]
  else theme.shape = { ...(theme.shape ?? {}), [token]: fallback }
  // 恢复也是一次编辑：不置脏会让"保存"按钮点不了，改动就丢了。
  return { ...general, currentTheme: theme, themeDirty: true }
}

/** 换种子/风格/对比度：整表重算，明暗两套一起换。 */
export function regenerateTheme(
  general: General,
  source: ThemeSource,
  builtin: ThemeFile
): General {
  const theme = currentOf(general, builtin)
  const next: ThemeFile = {
    ...theme,
    source,
    schemes: {
      light: { colors: generateColors(source, 'light') },
      dark: { colors: generateColors(source, 'dark') },
    },
  }
  return { ...general, currentTheme: next, themeDirty: true }
}

export function resetAll(general: General): General {
  return { ...general, themeId: BUILTIN_ID, currentTheme: null, themeDirty: false }
}

function nextCustomId(themes: ThemeFile[]): string {
  let max = 0
  for (const theme of themes) {
    const match = CUSTOM_ID.exec(theme.id)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `custom-${max + 1}`
}

export function saveCurrent(
  general: General,
  name: string,
  builtin: ThemeFile
): { general: General; error?: string } {
  const trimmed = name.trim()
  if (!trimmed) return { general, error: '名称不能为空' }

  const taken = general.themes.some(
    (theme) => theme.id !== general.themeId && theme.name === trimmed
  )
  if (taken || trimmed === builtin.name) return { general, error: `已有同名主题：${trimmed}` }

  // 来源是默认、或快照丢了（损坏设置），都只能新建：拿内置快照去覆盖库条目会丢数据
  const fromDefault = general.themeId === BUILTIN_ID || general.currentTheme === null
  const replacing = fromDefault ? undefined : findEntry(general, general.themeId)
  const id = replacing ? replacing.id : nextCustomId(general.themes)
  const snapshot: ThemeFile = { ...currentOf(general, builtin), id, name: trimmed }
  const themes = replacing
    ? general.themes.map((theme) => (theme.id === id ? snapshot : theme))
    : [...general.themes, snapshot]

  return {
    general: {
      ...general,
      themes,
      themeId: id,
      currentTheme: snapshot,
      themeDirty: false,
    },
  }
}

export function deleteTheme(general: General, id: string): General {
  const themes = general.themes.filter((theme) => theme.id !== id)
  if (general.themeId !== id) return { ...general, themes }
  // 配色留着，只是来源没了：用户可以马上另存回去，而不是白丢一次调色。
  return { ...general, themes, themeId: BUILTIN_ID, themeDirty: true }
}

export function importTheme(general: General, entry: ThemeFile, builtin: ThemeFile): General {
  const exists = general.themes.some((theme) => theme.id === entry.id)
  const themes = exists
    ? general.themes.map((theme) => (theme.id === entry.id ? entry : theme))
    : [...general.themes, entry]
  return {
    ...general,
    themes,
    themeId: entry.id,
    currentTheme: effectiveOf(entry, builtin),
    themeDirty: false,
  }
}

export function exportOf(general: General, id: string, builtin: ThemeFile): ThemeFile {
  if (id === BUILTIN_ID) {
    return { ...clone(builtin), id: 'custom-default', name: `${builtin.name}（自定义）` }
  }
  return effectiveOf(findEntry(general, id) ?? builtin, builtin)
}

export function serializeTheme(theme: ThemeFile): string {
  return JSON.stringify(theme, null, 2) + '\n'
}

/** 文件名 → 主题 id：id 只收 `[A-Za-z0-9._-]`，全非法时返回空串由调用方兜底。 */
export function themeSlug(fileName: string): string {
  return fileName
    .replace(/\.json$/i, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
}

export function swatchesOf(theme: ThemeFile): { light: string[]; dark: string[] } {
  const pick = (scheme: SchemeName): string[] =>
    SWATCH_TOKENS.map((token) => theme.schemes[scheme].colors[token] ?? '')
  return { light: pick('light'), dark: pick('dark') }
}
