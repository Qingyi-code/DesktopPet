import { expect, it } from 'vitest'
// @ts-expect-error type error without @types/node package
import { readFileSync } from 'node:fs'
// @ts-expect-error type error without @types/node package
import { fileURLToPath } from 'node:url'

// vitest 对 CSS 导入（含 ?raw）一律返回空，守门只能走文件系统读取
const tokensCss = readFileSync(
  fileURLToPath(new URL('./tokens.css', import.meta.url)),
  'utf8'
)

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
