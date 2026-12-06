import {
  argbFromHex,
  Hct,
  hexFromArgb,
  MaterialDynamicColors,
  SchemeExpressive,
  SchemeMonochrome,
  SchemeNeutral,
  SchemeTonalSpot,
  SchemeVibrant,
  TonalPalette,
  type DynamicScheme,
} from '@material/material-color-utilities'
import {
  COLOR_ROLES,
  DEFAULT_SEED,
  DEFAULT_SUCCESS_SEED,
  SUCCESS_ROLES,
} from './tokens'
import type { SchemeName, ThemeFile, ThemeSource, ThemeVariant } from './types'

const HEX_INPUT = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

/** 输入可以带不带 `#`、3 位或 6 位，统一成小写 `#rrggbb`；非法值回落默认种子。 */
export function normalizeHex(input: string): string {
  const match = HEX_INPUT.exec(input.trim())
  if (!match) return DEFAULT_SEED.toLowerCase()
  const body = match[1].toLowerCase()
  return `#${body.length === 3 ? [...body].map((char) => char + char).join('') : body}`
}

type SchemeCtor = new (
  hct: Hct,
  isDark: boolean,
  contrastLevel: number,
  specVersion?: '2021' | '2025'
) => DynamicScheme

const VARIANTS: Record<ThemeVariant, SchemeCtor> = {
  tonalSpot: SchemeTonalSpot,
  vibrant: SchemeVibrant,
  expressive: SchemeExpressive,
  neutral: SchemeNeutral,
  monochrome: SchemeMonochrome,
}

interface ColorGetter {
  getArgb(scheme: DynamicScheme): number
}

function camelCase(role: string): string {
  return role.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase())
}

/** 成功色的四级取色：light 40/100/90/10，dark 80/20/30/90。 */
const SUCCESS_TONES: Record<SchemeName, [number, number, number, number]> = {
  light: [40, 100, 90, 10],
  dark: [80, 20, 30, 90],
}

/**
 * 只存种子色，所有角色都由 MCU 生成：这是"主题 = 一颗种子"的唯一实现，
 * 手改主题文件里的单个颜色不会再被下一代主题继承。
 */
export function generateColors(source: ThemeSource, scheme: SchemeName): Record<string, string> {
  const isDark = scheme === 'dark'
  const Scheme = VARIANTS[source.variant]
  // MCU 0.4 的静态角色字段已废弃，且 colorSpec 默认 2025；显式锁 2021 保证生成稳定
  const dynamicScheme = new Scheme(
    Hct.fromInt(argbFromHex(normalizeHex(source.seed))),
    isDark,
    source.contrast,
    '2021'
  )
  const dynamicColors = new MaterialDynamicColors() as unknown as Record<
    string,
    () => ColorGetter
  >

  const colors: Record<string, string> = {}
  for (const role of COLOR_ROLES) {
    colors[role] = hexFromArgb(dynamicColors[camelCase(role)]().getArgb(dynamicScheme))
  }

  const success = TonalPalette.fromHct(
    Hct.fromInt(argbFromHex(normalizeHex(source.successSeed ?? DEFAULT_SUCCESS_SEED)))
  )
  const tones = SUCCESS_TONES[scheme]
  SUCCESS_ROLES.forEach((role, index) => {
    colors[role] = hexFromArgb(success.tone(tones[index]))
  })
  return colors
}

export function buildThemeFile(opts: {
  id: string
  name: string
  source: ThemeSource
  shape?: Record<string, string>
}): ThemeFile {
  return {
    $version: 2,
    id: opts.id,
    name: opts.name,
    source: opts.source,
    ...(opts.shape ? { shape: opts.shape } : {}),
    schemes: {
      light: { colors: generateColors(opts.source, 'light') },
      dark: { colors: generateColors(opts.source, 'dark') },
    },
  }
}
