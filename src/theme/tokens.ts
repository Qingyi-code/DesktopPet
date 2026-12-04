/** 主题文件只允许改这些 token，其余 key 一律丢弃（见 `compile.ts`）。 */
export const COLOR_TOKENS = [
  'primary',
  'on-primary',
  'surface',
  'on-surface',
  'on-surface-variant',
  'surface-container-lowest',
  'surface-container-low',
  'surface-container',
  'surface-container-high',
  'surface-container-highest',
  'outline',
  'outline-variant',
  'error',
  'success',
] as const
export type ColorToken = (typeof COLOR_TOKENS)[number]

export const SHAPE_TOKENS = ['radius-sm', 'radius-md', 'radius-lg'] as const
export type ShapeToken = (typeof SHAPE_TOKENS)[number]

const COLORS = new Set<string>(COLOR_TOKENS)
const SHAPES = new Set<string>(SHAPE_TOKENS)

export function isColorToken(name: string): boolean {
  return COLORS.has(name)
}

export function isShapeToken(name: string): boolean {
  return SHAPES.has(name)
}
