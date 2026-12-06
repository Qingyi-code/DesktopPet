import { describe, expect, it } from 'vitest'
// @ts-expect-error type error without @types/node package
import { readFile } from 'node:fs/promises'
import { COLOR_TOKENS, DEFAULT_SEED, DEFAULT_SHAPE, DEFAULT_SUCCESS_SEED } from '../../src/theme/tokens'
import { buildThemeFile, generateColors, normalizeHex } from '../../src/theme/generate'

declare const process: { env: Record<string, string | undefined> }

const source = {
  seed: DEFAULT_SEED,
  variant: 'tonalSpot' as const,
  contrast: 0 as const,
  successSeed: DEFAULT_SUCCESS_SEED,
}
const HEX = /^#[0-9a-f]{6}$/

describe('generateColors', () => {
  it('角色齐全且都是 hex', () => {
    const colors = generateColors(source, 'light')
    expect(Object.keys(colors).sort()).toEqual([...COLOR_TOKENS].sort())
    for (const value of Object.values(colors)) expect(value).toMatch(HEX)
  })

  it('同一输入稳定，明暗不同', () => {
    expect(generateColors(source, 'light')).toEqual(generateColors(source, 'light'))
    expect(generateColors(source, 'light').primary).not.toBe(generateColors(source, 'dark').primary)
  })

  it('success 四个扩展角色随明暗变化', () => {
    const light = generateColors(source, 'light')
    const dark = generateColors(source, 'dark')
    expect(light['success']).toMatch(HEX)
    expect(light['on-success']).toMatch(HEX)
    expect(light['success-container']).toMatch(HEX)
    expect(light['on-success-container']).toMatch(HEX)
    expect(light['success']).not.toBe(dark['success'])
  })

  it('normalizeHex 展开三位并转小写', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc')
    expect(normalizeHex('#0B57D0')).toBe('#0b57d0')
  })

  it('默认主题文件与生成结果一致（WRITE_DEFAULT_THEME=1 时重写）', async () => {
    const expected = buildThemeFile({ id: 'default', name: '默认', source, shape: DEFAULT_SHAPE })
    const url = new URL('../../src/theme/default.json', import.meta.url)
    if (process.env.WRITE_DEFAULT_THEME === '1') {
      // @ts-expect-error type error without @types/node package
      const { writeFile } = await import('node:fs/promises')
      await writeFile(url, JSON.stringify(expected, null, 2) + '\n')
      return
    }
    const actual = JSON.parse(await readFile(url, 'utf8'))
    expect(actual).toEqual(expected)
  })
})
