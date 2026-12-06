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

const SPACE: Array<[string, string]> = [
  ['--dp-space-1', '4px'],
  ['--dp-space-2', '8px'],
  ['--dp-space-3', '12px'],
  ['--dp-space-4', '16px'],
  ['--dp-space-5', '24px'],
  ['--dp-space-6', '32px'],
]

it('声明 4dp 基线网格间距刻度', () => {
  for (const [name, value] of SPACE) {
    expect(tokensCss).toContain(`${name}: ${value};`)
  }
})
