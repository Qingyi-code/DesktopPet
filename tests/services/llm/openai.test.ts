import { describe, it, expect } from 'vitest'
import { readDelta, toOpenAiBody, mapFailure } from '../../../src/services/llm/openai'
import type { OpenAiModelConfig } from '../../../src/services/llm/models'

const config: OpenAiModelConfig = {
  id: 'o1',
  name: 'OpenAI',
  type: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  temperature: 0.7,
  maxTokens: 1024,
}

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

  it('thinking 非 off 时写入 reasoning_effort', () => {
    const body = toOpenAiBody(
      { messages: [{ role: 'user', content: 'hi' }], thinking: 'medium' },
      config
    )
    expect(body.reasoning_effort).toBe('medium')
  })

  it('thinking 为 off 或缺省时不带 reasoning_effort', () => {
    expect(
      toOpenAiBody({ messages: [{ role: 'user', content: 'hi' }], thinking: 'off' }, config)
    ).not.toHaveProperty('reasoning_effort')
    expect(
      toOpenAiBody({ messages: [{ role: 'user', content: 'hi' }] }, config)
    ).not.toHaveProperty('reasoning_effort')
  })

  it('content 数组原样透传给模型服务', () => {
    const parts = [
      { type: 'image_url' as const, image_url: { url: 'data:image/jpeg;base64,AAA' } },
      { type: 'text' as const, text: '这是什么' },
    ]
    const body = toOpenAiBody({ messages: [{ role: 'user', content: parts }] }, config)
    const messages = body.messages as { content: unknown }[]
    expect(messages[0].content).toBe(parts)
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

  it('流里带 error 时抛错，而不是当空内容吞掉', () => {
    expect(() =>
      readDelta('{"error":{"message":"overloaded","code":"server_error"}}')
    ).toThrow(/overloaded/)
  })
})

describe('mapFailure', () => {
  it('按 kind 与状态码映射', () => {
    expect(mapFailure('no-key', null, 'x').code).toBe('config')
    expect(mapFailure('no-config', null, 'x').code).toBe('config')
    expect(mapFailure('disabled', null, 'x').code).toBe('config')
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
