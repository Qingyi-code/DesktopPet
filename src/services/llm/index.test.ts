import { describe, it, expect } from 'vitest'
import { createLlmService } from './index'
import type { LlmConfig } from './index'
import type { LlmCall, LlmTransport } from './transport'

const allowed: LlmConfig = {
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  temperature: 0.7,
  maxTokens: 1024,
  allowPlugins: true,
}

function fakeTransport(data: string[]) {
  const calls: LlmCall[] = []
  const transport: LlmTransport = {
    async *stream(call) {
      calls.push(call)
      for (const piece of data) yield piece
    },
  }
  return { calls, transport }
}

async function drain(iterable: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = []
  for await (const piece of iterable) out.push(piece)
  return out
}

describe('createLlmService.chat', () => {
  it('把 data 载荷解析成文本', async () => {
    const t = fakeTransport(['{"choices":[{"delta":{"content":"你"}}]}', '[DONE]'])
    const llm = createLlmService({ loadConfig: async () => allowed, transport: t.transport })
    await expect(drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }] }))).resolves.toEqual([
      '你',
    ])
    expect(t.calls[0].body.model).toBe('gpt-4o-mini')
    // 请求地址与 Key 都由 Rust 持有：交给传输层的载荷里不该出现 url
    expect(Object.keys(t.calls[0]).sort()).toEqual(['body', 'id'])
  })

  it('关掉开关时抛 config 错误，不发请求', async () => {
    const t = fakeTransport([])
    const llm = createLlmService({
      loadConfig: async () => ({ ...allowed, allowPlugins: false }),
      transport: t.transport,
    })
    await expect(drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }] }))).rejects.toMatchObject({
      code: 'config',
    })
    expect(t.calls).toHaveLength(0)
  })

  it('空消息列表抛 config 错误', async () => {
    const t = fakeTransport([])
    const llm = createLlmService({ loadConfig: async () => allowed, transport: t.transport })
    await expect(drain(llm.chat({ messages: [] }))).rejects.toMatchObject({ code: 'config' })
    expect(t.calls).toHaveLength(0)
  })

  it('ignorePluginGate 让「测试连接」绕过总开关', async () => {
    const t = fakeTransport(['{"choices":[{"delta":{"content":"好"}}]}'])
    const llm = createLlmService({
      loadConfig: async () => ({ ...allowed, allowPlugins: false }),
      transport: t.transport,
      ignorePluginGate: true,
    })
    await expect(drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }] }))).resolves.toEqual([
      '好',
    ])
    expect(t.calls).toHaveLength(1)
  })
})

describe('createLlmService.complete', () => {
  it('拼成一整段', async () => {
    const t = fakeTransport([
      '{"choices":[{"delta":{"content":"你"}}]}',
      '{"choices":[{"delta":{"content":"好"}}]}',
    ])
    const llm = createLlmService({ loadConfig: async () => allowed, transport: t.transport })
    await expect(llm.complete({ messages: [{ role: 'user', content: 'hi' }] })).resolves.toBe('你好')
  })
})
