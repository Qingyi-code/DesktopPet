export type SchemeName = 'light' | 'dark'

export interface ThemeScheme {
  colors: Record<string, string>
}

/**
 * 一个主题文件带明暗两套（§8.7）。shape 是圆角之类的非颜色值，
 * 与色值分开存，方便文档里只讲颜色。
 */
export interface ThemeFile {
  $version: number
  id: string
  name: string
  shape?: Record<string, string>
  schemes: Record<SchemeName, ThemeScheme>
}
