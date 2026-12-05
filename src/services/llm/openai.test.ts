import { describe, it, expect } from 'vitest'
import { chatUrl, readDelta, toOpenAiBody, mapFailure } from './openai'
import type { LlmConfig } from './openai'

const config: LlmConfig = {
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  temperature: 0.7,
  maxTokens: 1024,
  allowPlugins: true,
}

describe('chatUrl', () => {
  it('拼在 baseUrl 后面，容忍尾部斜杠', () => {
    expect(chatUrl('https://api.openai.com/v1')).toBe('https://api.openai.com/v1/chat/completions')
    expect(chatUrl('https://api.openai.com/v1/')).toBe('https://api.openai.com/v1/chat/completions')
    expect(chatUrl('http://localhost:11434/v1///')).toBe('http://localhost:11434/v1/chat/completions')
  })

  it('已经写全时不重复拼接', () => {
    expect(chatUrl('https://api.openai.com/v1/chat/completions')).toBe(
      'https://api.openai.com/v1/chat/completions'
    )
  })
})

describe('toOpenAiBody', () => {
  it('缺省值来自配置，且总是流式', () => {
    const body = toOpenAiBody({ messages: [{ role: 'user', content: 'hi' }] }, config)
    expect(body).toEqual({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'hi' }],
      stream: true,
      temperature: 0.7,
      max_tokens: 1024,
    })
  })

  it('请求里的参数覆盖配置', () => {
    const body = toOpenAiBody(
      { messages: [{ role: 'user', content: 'hi' }], model: 'gpt-4o', temperature: 0, maxTokens: 16 },
      config
    )
    expect(body.model).toBe('gpt-4o')
    expect(body.temperature).toBe(0)
    expect(body.max_tokens).toBe(16)
  })
})

describe('readDelta', () => {
  it('取出增量文本', () => {
    expect(readDelta('{"choices":[{"delta":{"content":"你"}}]}')).toBe('你')
  })

  it('没有内容时返回 null', () => {
    expect(readDelta('[DONE]')).toBeNull()
    expect(readDelta('{"choices":[{"delta":{"role":"assistant"}}]}')).toBeNull()
    expect(readDelta('{"choices":[]}')).toBeNull()
    expect(readDelta('not json')).toBeNull()
  })
})

describe('mapFailure', () => {
  it('按 kind 与状态码映射', () => {
    expect(mapFailure('no-key', null, 'x').code).toBe('config')
    expect(mapFailure('invalid-url', null, 'x').code).toBe('config')
    expect(mapFailure('network', null, 'x').code).toBe('network')
    expect(mapFailure('http', 401, 'x').code).toBe('auth')
    expect(mapFailure('http', 403, 'x').code).toBe('auth')
    expect(mapFailure('http', 429, 'x').code).toBe('rate-limit')
    expect(mapFailure('http', 500, 'x').code).toBe('server')
    expect(mapFailure('weird', 418, 'x').code).toBe('server')
  })

  it('保留状态码与原始信息', () => {
    const err = mapFailure('http', 429, 'slow down')
    expect(err.status).toBe(429)
    expect(err.message).toContain('slow down')
    expect(err).toBeInstanceOf(Error)
  })
})
