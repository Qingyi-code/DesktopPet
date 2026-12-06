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

const ROLES = [
  'body-large',
  'body-medium',
  'body-small',
  'label-large',
  'label-medium',
  'label-small',
  'title-medium',
  'headline-small',
] as const
const PROPS = ['font', 'size', 'weight', 'line-height'] as const

it('声明 8 个 typescale 角色 × 4 个属性（M3 默认值）', () => {
  for (const role of ROLES) {
    for (const prop of PROPS) {
      expect(tokensCss, `${role}-${prop}`).toContain(`--md-sys-typescale-${role}-${prop}:`)
    }
  }
  expect(tokensCss).toContain('--md-sys-typescale-title-medium-weight: 500;')
  expect(tokensCss).toContain('--md-sys-typescale-body-large-size: 1rem;')
  expect(tokensCss).toContain('--md-sys-typescale-label-small-size: 0.6875rem;')
})

it('dp-font 别名指向角色变量', () => {
  expect(tokensCss).toContain('--dp-font-xs: var(--md-sys-typescale-body-small-size);')
  expect(tokensCss).toContain('--dp-font-sm: var(--md-sys-typescale-body-medium-size);')
  expect(tokensCss).toContain('--dp-font-md: var(--md-sys-typescale-title-medium-size);')
  expect(tokensCss).toContain('--dp-font-lg: var(--md-sys-typescale-label-large-size);')
})

it('设置域无 dp-font 引用与硬编码字号', () => {
  for (const [path, source] of Object.entries(SOURCES)) {
    if (!SETTINGS_DOMAIN.test(path)) continue
    expect(source, path).not.toMatch(/--dp-font-/)
    expect(source, path).not.toMatch(/font-size:\s*\d+px/)
  }
})

it('全 src 无 dp-font 引用与硬编码字号（tokens.css 别名定义除外）', () => {
  for (const [path, source] of Object.entries(SOURCES)) {
    if (path.endsWith('tokens.css')) continue
    expect(source, path).not.toMatch(/--dp-font-/)
    expect(source, path).not.toMatch(/font-size:\s*\d+px/)
  }
})
