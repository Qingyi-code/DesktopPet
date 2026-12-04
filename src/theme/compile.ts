import type { ColorMode } from '../services/settings'
import type { SchemeName, ThemeFile } from './types'

const SCHEMES: SchemeName[] = ['light', 'dark']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringRecord(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {}
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string' && value !== '') out[key] = value
  }
  return out
}

function fallback(builtin: ThemeFile, reason: string): { theme: ThemeFile; warnings: string[] } {
  return { theme: builtin, warnings: [`主题文件不可用（${reason}），已回落默认`] }
}

/**
 * 用户主题只需要写"想改的那几个色"，缺的用内置主题同 scheme 的补齐——
 * 否则换个主题就会有一半界面是透明/继承色（§8.7）。
 */
export function compileTheme(
  raw: unknown,
  builtin: ThemeFile
): { theme: ThemeFile; warnings: string[] } {
  if (!isRecord(raw)) return fallback(builtin, '不是对象')

  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!id) return fallback(builtin, '缺少 id')
  if (id === builtin.id) return fallback(builtin, `id 与内置主题重名：${id}`)
  if (!isRecord(raw.schemes)) return fallback(builtin, '缺少 schemes')

  const warnings: string[] = []
  const schemes = {} as ThemeFile['schemes']

  for (const scheme of SCHEMES) {
    const candidate = raw.schemes[scheme]
    if (!isRecord(candidate)) {
      warnings.push(`缺少 ${scheme} 配色，已用默认`)
      schemes[scheme] = { colors: { ...builtin.schemes[scheme].colors } }
      continue
    }
    schemes[scheme] = {
      colors: { ...builtin.schemes[scheme].colors, ...stringRecord(candidate.colors) },
    }
  }

  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id
  const shape = {
    ...(builtin.shape ?? {}),
    ...stringRecord(raw.shape),
  }

  return {
    theme: { $version: 1, id, name, shape, schemes },
    warnings,
  }
}

export function resolveScheme(mode: ColorMode, systemIsDark: boolean): SchemeName {
  if (mode === 'light') return 'light'
  if (mode === 'dark') return 'dark'
  return systemIsDark ? 'dark' : 'light'
}

/**
 * 变量名必须与 `styles/tokens.css` 一致：颜色 `--dp-color-*`、
 * 圆角 `--dp-shape-*`。名字对不上就等于没换主题。
 */
export function toCssVars(theme: ThemeFile, scheme: SchemeName): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const [key, value] of Object.entries(theme.schemes[scheme].colors)) {
    vars[`--dp-color-${key}`] = value
  }
  for (const [key, value] of Object.entries(theme.shape ?? {})) {
    vars[`--dp-shape-${key}`] = value
  }
  return vars
}
