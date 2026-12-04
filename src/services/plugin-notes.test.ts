import { describe, expect, it } from 'vitest'
import { DEBOUNCE_MS, PLACEHOLDER, shouldRestore } from '../../plugins/com.desktoppet.notes/index.js'

describe('随手记插件', () => {
  it('占位提示与防抖时长是定值', () => {
    expect(PLACEHOLDER).toBe('写点什么')
    expect(DEBOUNCE_MS).toBe(400)
  })

  // 读存储是异步的：期间用户已经开始打字时，不能拿旧值把新输入顶掉
  it('只在卡里还是空的时候回填旧文本', () => {
    expect(shouldRestore('旧内容', '')).toBe(true)
    expect(shouldRestore('旧内容', '正在打的字')).toBe(false)
    expect(shouldRestore('', '')).toBe(false)
    expect(shouldRestore(undefined, '')).toBe(false)
  })
})
