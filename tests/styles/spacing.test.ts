import { expect, it } from 'vitest'
// @ts-expect-error type error without @types/node package
import { readdirSync, readFileSync } from 'node:fs'
// @ts-expect-error type error without @types/node package
import { join } from 'node:path'
// @ts-expect-error type error without @types/node package
import { fileURLToPath } from 'node:url'

// vitest 对 CSS 导入（含 ?raw）一律返回空，守门只能走文件系统读取
const tokensCss = readFileSync(
  fileURLToPath(new URL('../../src/styles/tokens.css', import.meta.url)),
  'utf8'
)

/** 全部 .vue/.css 源码（`src/` 前缀的相对路径 → 内容），供域级守门扫描 */
const SOURCES: Record<string, string> = {}
{
  const srcDir = fileURLToPath(new URL('../../src', import.meta.url))
  for (const rel of readdirSync(srcDir, { recursive: true }) as string[]) {
    if (!/\.(vue|css)$/.test(rel)) continue
    const path = `src/${rel}`
    SOURCES[path] = readFileSync(join(srcDir, rel), 'utf8')
  }
}

const SETTINGS_DOMAIN = /src\/(windows\/settings|components\/ui)\//

const SPACE: Array<[string, string]> = [
  ['--dp-space-1', '4px'],
  ['--dp-space-2', '8px'],
  ['--dp-space-3', '12px'],
  ['--dp-space-4', '16px'],
  ['--dp-space-5', '24px'],
  ['--dp-space-6', '32px'],
]

const RESTORE: Array<[string, string]> = [
  ['--md-filled-button-container-height', '40px'],
  ['--md-outlined-button-container-height', '40px'],
  ['--md-text-button-container-height', '40px'],
  ['--md-outlined-field-top-space', '8px'],
  ['--md-outlined-field-bottom-space', '8px'],
  // md-outlined-text-field 的 :host 桥接（--md-outlined-field-top-space: var(--_top-space)）
  // 令 field 级 token 对其无效，必须显式覆盖 text-field 级 token
  ['--md-outlined-text-field-top-space', '8px'],
  ['--md-outlined-text-field-bottom-space', '8px'],
  ['--md-filter-chip-container-height', '32px'],
  ['--md-icon-button-state-layer-height', '40px'],
  ['--md-icon-button-state-layer-width', '40px'],
  ['--md-icon-button-icon-size', '24px'],
]

it('声明 4dp 基线网格间距刻度', () => {
  for (const [name, value] of SPACE) {
    expect(tokensCss).toContain(`${name}: ${value};`)
  }
})

it('设置域恢复 M3 默认密度且全局紧凑覆盖保留', () => {
  const page = SOURCES['src/windows/settings/SettingsPage.vue']
  for (const [name, value] of RESTORE) {
    expect(page, name).toContain(`${name}: ${value};`)
  }
  // 全局紧凑 token 原样保留：其他窗口维持 32px 密度
  const controls = SOURCES['src/styles/controls.css']
  expect(controls).toContain('--md-filled-button-container-height: 32px;')
  expect(controls).toContain('--md-filter-chip-container-height: 28px;')
  expect(controls).toContain('--md-icon-button-state-layer-height: 28px;')
})

it('SettingSection/SettingRow 间距走刻度变量', () => {
  const section = SOURCES['src/windows/settings/layout/SettingSection.vue']
  const row = SOURCES['src/windows/settings/layout/SettingRow.vue']
  expect(section).toContain('gap: var(--dp-space-4, 16px);')
  expect(section).toContain('gap: var(--dp-space-2, 8px);')
  expect(section).toContain('gap: var(--dp-space-3, 12px);')
  expect(row).toContain('gap: var(--dp-space-3, 12px);')
  expect(row).toContain('gap: var(--dp-space-2, 8px);')
  expect(row).toContain('flex: 0 0 auto;')
  expect(row).toContain('min-width: 104px;')
})

const PANES = [
  'src/windows/settings/AboutPane.vue',
  'src/windows/settings/GeneralPane.vue',
  'src/windows/settings/PetPane.vue',
  'src/windows/settings/PanelPane.vue',
  'src/windows/settings/LlmPane.vue',
  'src/windows/settings/PluginsPane.vue',
  'src/windows/settings/ThemePane.vue',
]

it('设置 pane 顶层间距为 32px 档', () => {
  for (const path of PANES) {
    expect(SOURCES[path], path).toContain('gap: var(--dp-space-6, 32px);')
  }
})

it('设置域无硬编码 gap', () => {
  for (const [path, source] of Object.entries(SOURCES)) {
    if (!SETTINGS_DOMAIN.test(path)) continue
    expect(source, path).not.toMatch(/gap:\s*\d+px/)
  }
  expect(SOURCES['src/styles/controls.css']).not.toMatch(/gap:\s*\d+px/)
})
