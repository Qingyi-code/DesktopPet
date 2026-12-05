import { describe, it, expect } from 'vitest'
import {
  HISTORY_LIMIT,
  trimHistory,
  loadHistory,
  canSend,
  errorText,
  buildRequest,
  SYSTEM_PROMPT,
} from '../../plugins/com.desktoppet.chat/index.js'

const msg = (role: string, content: string) => ({ role, content })

describe('trimHistory', () => {
  it('超过上限只留最近 40 条，且不改入参', () => {
    const long = Array.from({ length: 50 }, (_, i) =>
      msg(i % 2 === 0 ? 'user' : 'assistant', `m${i}`)
    )
    const kept = trimHistory(long)
    expect(kept).toHaveLength(HISTORY_LIMIT)
    expect(kept[kept.length - 1].content).toBe('m49')
    expect(long).toHaveLength(50)
  })

  it('裁剪后首条是 assistant 就丢掉它', () => {
    const list = [msg('user', 'a'), msg('assistant', 'b'), msg('user', 'c')]
    expect(trimHistory(list, 2)).toEqual([msg('user', 'c')])
  })
})

describe('loadHistory', () => {
  it('坏数据回落成空历史', () => {
    expect(loadHistory(null)).toEqual([])
    expect(loadHistory('oops')).toEqual([])
    expect(loadHistory({ a: 1 })).toEqual([])
  })

  it('丢掉 role 非法与 content 非字符串的项', () => {
    const raw = [
      msg('user', 'hi'),
      { role: 'robot', content: 'x' },
      { role: 'user', content: 42 },
      msg('assistant', 'yo'),
      null,
    ]
    expect(loadHistory(raw)).toEqual([msg('user', 'hi'), msg('assistant', 'yo')])
  })
})

describe('canSend', () => {
  it('空白与发送中都算不能发', () => {
    expect(canSend('', false)).toBe(false)
    expect(canSend('   ', false)).toBe(false)
    expect(canSend('hi', true)).toBe(false)
    expect(canSend('hi', false)).toBe(true)
  })
})

describe('errorText', () => {
  it('六种 code 都能给出可读提示', () => {
    expect(errorText('config')).toContain('设置')
    expect(errorText('auth')).toContain('Key')
    expect(errorText('rate-limit')).toContain('稍后再试')
    expect(errorText('network')).toContain('网络')
    expect(errorText('server')).toContain('模型服务')
    expect(errorText('aborted')).toContain('停止')
  })

  it('不认识的 code 也有兜底文案', () => {
    expect(errorText('weird').length).toBeGreaterThan(0)
  })
})

describe('buildRequest', () => {
  it('系统提示在前，新用户消息在最后，且不改入参', () => {
    const history = [msg('user', '早'), msg('assistant', '早呀')]
    const messages = buildRequest(history, '在吗')
    expect(messages[0]).toEqual({ role: 'system', content: SYSTEM_PROMPT })
    expect(messages[messages.length - 1]).toEqual({ role: 'user', content: '在吗' })
    expect(messages).toHaveLength(4)
    expect(history).toHaveLength(2)
  })
})
