import { describe, expect, it } from 'vitest'
import { DEBOUNCE_MS, PLACEHOLDER } from '../../plugins/com.desktoppet.notes/index.js'

describe('随手记插件', () => {
  it('占位提示与防抖时长是定值', () => {
    expect(PLACEHOLDER).toBe('写点什么')
    expect(DEBOUNCE_MS).toBe(400)
  })
})
