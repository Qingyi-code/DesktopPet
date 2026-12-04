import type { ColorMode } from '../services/settings'
import { isColorToken, isShapeToken } from './tokens'
import type { SchemeName, ThemeFile } from './types'

const SCHEMES: SchemeName[] = ['light', 'dark']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 只收白名单内的 key：主题文件来自用户/外部，未知 token 写进 CSS 变量
 * 不会生效，但会悄悄留一份无效数据，所以直接丢弃并汇总成一条 warning。
 */
function tokenRecord(
  raw: unknown,
  isToken: (name: string) => boolean,
  unknown: Set<string>
): Record<string, string> {
  if (!isRecord(raw)) return {}
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (!isToken(key)) {
      unknown.add(key)
      continue
    }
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
  const unknown = new Set<string>()
  const schemes = {} as ThemeFile['schemes']

  for (const scheme of SCHEMES) {
    const candidate = raw.schemes[scheme]
    if (!isRecord(candidate)) {
      warnings.push(`缺少 ${scheme} 配色，已用默认`)
      schemes[scheme] = { colors: { ...builtin.schemes[scheme].colors } }
      continue
    }
    schemes[scheme] = {
      colors: {
        ...builtin.schemes[scheme].colors,
        ...tokenRecord(candidate.colors, isColorToken, unknown),
      },
    }
  }

  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id
  const shape = {
    ...(builtin.shape ?? {}),
    ...tokenRecord(raw.shape, isShapeToken, unknown),
  }

  if (unknown.size) warnings.push(`未知 token 已忽略：${[...unknown].join('、')}`)

  return {
    theme: { $version: 1, id, name, shape, schemes },
    warnings,
  }
}

const THEME_ID = /^[A-Za-z0-9._-]+$/

export type ParseFailure = 'not-object' | 'no-schemes' | 'bad-id'

/**
 * 导入文件只做校验与白名单过滤，不做"默认打底"——合并交给 `compileTheme`，
 * 这样导出的文件再导入能原样往返（§8.8）。
 */
export function parseThemeFile(
  raw: unknown,
  opts: { fallbackId: string }
): { ok: true; theme: ThemeFile } | { ok: false; reason: ParseFailure } {
  if (!isRecord(raw)) return { ok: false, reason: 'not-object' }

  const declared = typeof raw.id === 'string' ? raw.id.trim() : ''
  const id = declared || opts.fallbackId.trim()
  if (!THEME_ID.test(id) || id === 'default') return { ok: false, reason: 'bad-id' }
  if (!isRecord(raw.schemes)) return { ok: false, reason: 'no-schemes' }

  const unknown = new Set<string>()
  const schemes = {} as ThemeFile['schemes']
  for (const scheme of SCHEMES) {
    const candidate = raw.schemes[scheme]
    schemes[scheme] = {
      colors: isRecord(candidate)
        ? tokenRecord(candidate.colors, isColorToken, unknown)
        : {},
    }
  }

  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id
  return {
    ok: true,
    theme: {
      $version: 1,
      id,
      name,
      shape: tokenRecord(raw.shape, isShapeToken, unknown),
      schemes,
    },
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
