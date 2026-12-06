import { describe, it, expect } from 'vitest'
import { createLlmService } from '../../../src/services/llm/index'
import type { LlmCall, LlmTransport } from '../../../src/services/llm/transport'
import { DEFAULT_SETTINGS } from '../../../src/services/settings'

const openai = {
  id: 'o1',
  name: 'OpenAI',
  type: 'openai' as const,
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  temperature: 0.7,
  maxTokens: 1024,
}
const shijiang = {
  id: 's1',
  name: '诗酱',
  type: 'shijiang' as const,
  baseUrl: 'http://127.0.0.1:7863',
}
const base = {
  ...DEFAULT_SETTINGS,
  llm: { models: [openai, shijiang], activeId: 'o1', allowPlugins: true },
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

describe('createLlmService.listModels', () => {
  it('listModels 只给安全字段并标出使用中', async () => {
    const llm = createLlmService({ loadSettings: async () => base })
    const models = await llm.listModels()
    expect(models.map((m) => [m.id, m.active, m.capabilities.context])).toEqual([
      ['o1', true, true],
      ['s1', false, false],
    ])
    expect(JSON.stringify(models)).not.toContain('api.openai.com')
  })

  it('关闭总开关时 listModels 与 chat 都抛 config', async () => {
    const settings = { ...base, llm: { ...base.llm, allowPlugins: false } }
    const llm = createLlmService({ loadSettings: async () => settings })
    await expect(llm.listModels()).rejects.toMatchObject({ code: 'config' })
    await expect(
      drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }] }))
    ).rejects.toMatchObject({ code: 'config' })
  })
})

describe('createLlmService.chat', () => {
  it('指定不存在的模型抛 config', async () => {
    const llm = createLlmService({ loadSettings: async () => base })
    await expect(
      drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }], modelId: 'nope' }))
    ).rejects.toMatchObject({ code: 'config' })
  })

  it('一条模型都没有时抛 config', async () => {
    const settings = { ...base, llm: { models: [], activeId: null, allowPlugins: true } }
    const llm = createLlmService({ loadSettings: async () => settings })
    await expect(
      drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }] }))
    ).rejects.toMatchObject({ code: 'config' })
  })

  it('OpenAI 类型带 thinking 与上下文裁剪', async () => {
    const t = fakeTransport(['{"choices":[{"delta":{"content":"好"}}]}'])
    const llm = createLlmService({
      loadSettings: async () => base,
      transport: t.transport,
      newId: () => 'id-1',
    })
    await drain(
      llm.chat({
        messages: [
          { role: 'system', content: 's' },
          { role: 'user', content: '旧' },
          { role: 'assistant', content: '旧答' },
          { role: 'user', content: '新' },
        ],
        thinking: 'high',
        contextMessages: 0,
      })
    )
    expect(t.calls[0]).toMatchObject({ id: 'id-1', modelId: 'o1', endpoint: 'chat_completions' })
    expect(t.calls[0].body.reasoning_effort).toBe('high')
    expect(t.calls[0].body.messages).toEqual([
      { role: 'system', content: 's' },
      { role: 'user', content: '新' },
    ])
  })

  it('thinking=off 不写 reasoning_effort', async () => {
    const t = fakeTransport(['[DONE]'])
    const llm = createLlmService({ loadSettings: async () => base, transport: t.transport })
    await drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }], thinking: 'off' }))
    expect(t.calls[0].body).not.toHaveProperty('reasoning_effort')
  })

  it('服务端不认 reasoning_effort 时去掉它重试一次', async () => {
    const calls: LlmCall[] = []
    const transport: LlmTransport = {
      async *stream(call) {
        calls.push(call)
        if (calls.length === 1) {
          const err = new Error(
            'HTTP 400：Unrecognized request argument supplied: reasoning_effort'
          ) as Error & { code: string }
          err.code = 'server'
          throw err
        }
        yield '{"choices":[{"delta":{"content":"好"}}]}'
      },
    }
    const llm = createLlmService({ loadSettings: async () => base, transport })
    await expect(
      drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }], thinking: 'high' }))
    ).resolves.toEqual(['好'])
    expect(calls).toHaveLength(2)
    expect(calls[0].body.reasoning_effort).toBe('high')
    expect(calls[1].body).not.toHaveProperty('reasoning_effort')
  })

  it('其它 400 不重试', async () => {
    let count = 0
    const transport: LlmTransport = {
      async *stream() {
        count += 1
        const err = new Error('HTTP 400：bad request') as Error & { code: string }
        err.code = 'server'
        throw err
      },
    }
    const llm = createLlmService({ loadSettings: async () => base, transport })
    await expect(
      drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }], thinking: 'high' }))
    ).rejects.toMatchObject({ code: 'server' })
    expect(count).toBe(1)
  })

  it('诗酱只发最后一条 user，整段一次产出', async () => {
    const t = fakeTransport(['{"reply":"你好"}'])
    const llm = createLlmService({ loadSettings: async () => base, transport: t.transport })
    await expect(
      drain(
        llm.chat({
          messages: [
            { role: 'system', content: '人设' },
            { role: 'user', content: '旧' },
            { role: 'user', content: '新' },
          ],
          modelId: 's1',
          thinking: 'high',
          contextMessages: 0,
        })
      )
    ).resolves.toEqual(['你好'])
    expect(t.calls[0]).toMatchObject({
      modelId: 's1',
      endpoint: 'chat',
      body: { message: '新' },
    })
    expect(t.calls[0].body).not.toHaveProperty('messages')
  })

  it('空消息列表抛 config 错误', async () => {
    const t = fakeTransport([])
    const llm = createLlmService({ loadSettings: async () => base, transport: t.transport })
    await expect(drain(llm.chat({ messages: [] }))).rejects.toMatchObject({ code: 'config' })
    expect(t.calls).toHaveLength(0)
  })

  it('ignorePluginGate 让「测试连接」绕过总开关', async () => {
    const t = fakeTransport(['{"choices":[{"delta":{"content":"好"}}]}'])
    const llm = createLlmService({
      loadSettings: async () => ({ ...base, llm: { ...base.llm, allowPlugins: false } }),
      transport: t.transport,
      ignorePluginGate: true,
    })
    await expect(
      drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }] }))
    ).resolves.toEqual(['好'])
    expect(t.calls).toHaveLength(1)
  })
})

describe('createLlmService.complete', () => {
  it('拼成一整段', async () => {
    const t = fakeTransport([
      '{"choices":[{"delta":{"content":"你"}}]}',
      '{"choices":[{"delta":{"content":"好"}}]}',
    ])
    const llm = createLlmService({ loadSettings: async () => base, transport: t.transport })
    await expect(llm.complete({ messages: [{ role: 'user', content: 'hi' }] })).resolves.toBe('你好')
  })
})
