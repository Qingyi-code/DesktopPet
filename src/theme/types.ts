export type SchemeName = 'light' | 'dark'

export type ThemeVariant = 'tonalSpot' | 'vibrant' | 'expressive' | 'neutral' | 'monochrome'

/** MCU 的 contrastLevel：0 常规、0.5 中等、1 高对比 */
export type ContrastLevel = 0 | 0.5 | 1

/** 主题从一颗种子色生成整组角色；只存来源，颜色全部由生成器算出。 */
export interface ThemeSource {
  seed: string
  variant: ThemeVariant
  contrast: ContrastLevel
  /** 成功色是 M3 之外的扩展角色，单独一颗种子 */
  successSeed?: string
}

export interface ThemeScheme {
  colors: Record<string, string>
}

/**
 * 一个主题文件带明暗两套（§8.7）。shape 是圆角之类的非颜色值，
 * 与色值分开存，方便文档里只讲颜色。
 */
export interface ThemeFile {
  $version: 2
  id: string
  name: string
  source: ThemeSource
  shape?: Record<string, string>
  schemes: Record<SchemeName, ThemeScheme>
}
