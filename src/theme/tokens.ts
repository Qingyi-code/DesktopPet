/** M3 标准角色（37 个）+ 成功色扩展（4 个），主题文件只允许写这些 key。 */
export const COLOR_ROLES = [
  'background',
  'on-background',
  'surface',
  'on-surface',
  'surface-variant',
  'on-surface-variant',
  'surface-dim',
  'surface-bright',
  'surface-container-lowest',
  'surface-container-low',
  'surface-container',
  'surface-container-high',
  'surface-container-highest',
  'outline',
  'outline-variant',
  'inverse-surface',
  'inverse-on-surface',
  'inverse-primary',
  'shadow',
  'scrim',
  'surface-tint',
  'primary',
  'on-primary',
  'primary-container',
  'on-primary-container',
  'secondary',
  'on-secondary',
  'secondary-container',
  'on-secondary-container',
  'tertiary',
  'on-tertiary',
  'tertiary-container',
  'on-tertiary-container',
  'error',
  'on-error',
  'error-container',
  'on-error-container',
] as const

export const SUCCESS_ROLES = [
  'success',
  'on-success',
  'success-container',
  'on-success-container',
] as const

export const COLOR_TOKENS = [...COLOR_ROLES, ...SUCCESS_ROLES] as const
export type ColorToken = (typeof COLOR_TOKENS)[number]

export const SHAPE_TOKENS = ['radius-sm', 'radius-md', 'radius-lg'] as const
export type ShapeToken = (typeof SHAPE_TOKENS)[number]

/** 放在这里而不是 generate.ts：compile 不该把 MCU 拉进打包结果。 */
export const DEFAULT_SEED = '#0B57D0'
export const DEFAULT_SUCCESS_SEED = '#2E6B45'
export const DEFAULT_SHAPE: Record<ShapeToken, string> = {
  'radius-sm': '8px',
  'radius-md': '14px',
  'radius-lg': '20px',
}

const COLORS = new Set<string>(COLOR_TOKENS)
const SHAPES = new Set<string>(SHAPE_TOKENS)

export function isColorToken(name: string): boolean {
  return COLORS.has(name)
}

export function isShapeToken(name: string): boolean {
  return SHAPES.has(name)
}
