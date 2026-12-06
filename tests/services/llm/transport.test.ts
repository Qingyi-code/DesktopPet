import { describe, it, expect } from 'vitest'
import { createTransport } from '../../../src/services/llm/transport'
import type { LlmCall } from '../../../src/services/llm/transport'

const call: LlmCall = { id: 'req-1', modelId: 'o1', endpoint: 'chat_completions', body: {} }

interface FakeChannel<T> {
  onmessage: ((message: T) => void) | null
}

function harness(script: (emit: (m: unknown) => void) => void) {
  const calls: { command: string; args: Record<string, unknown> }[] = []
  let channel: FakeChannel<unknown> | null = null
  const invokeFn = async (command: string, args: Record<string, unknown>) => {
    calls.push({ command, args })
    if (command === 'llm_request') {
      queueMicrotask(() => script((m) => channel?.onmessage?.(m)))
    }
    return null
  }
  const createChannel = <T,>() => {
    channel = { onmessage: null }
    return channel as unknown as FakeChannel<T>
  }
  return { calls, invokeFn, createChannel }
}

async function collect(iterable: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = []
  for await (const piece of iterable) out.push(piece)
  return out
}

describe('createTransport', () => {
  it('把通道里的数据按顺序交出来', async () => {
    const h = harness((emit) => {
      emit({ type: 'delta', data: 'a' })
      emit({ type: 'delta', data: 'b' })
      emit({ type: 'end' })
    })
    const transport = createTransport(h)
    await expect(collect(transport.stream(call))).resolves.toEqual(['a', 'b'])
    // 地址由 Rust 自己从设置里读：渲染进程能决定 URL 就等于能把 Key 发到任意地址
    expect(h.calls[0].command).toBe('llm_request')
    expect(Object.keys(h.calls[0].args).sort()).toEqual(['call', 'onEvent'])
    expect(h.calls[0].args.call).toEqual({
      id: 'req-1',
      modelId: 'o1',
      endpoint: 'chat_completions',
      body: {},
    })
  })

  it('提前退出会调 llm_abort', async () => {
    const h = harness((emit) => {
      emit({ type: 'delta', data: 'a' })
      emit({ type: 'delta', data: 'b' })
      emit({ type: 'end' })
    })
    const transport = createTransport(h)
    for await (const piece of transport.stream(call)) {
      expect(piece).toBe('a')
      break
    }
    expect(h.calls.map((c) => c.command)).toEqual(['llm_request', 'llm_abort'])
    expect(h.calls[1].args).toEqual({ id: 'req-1' })
  })

  it('错误事件抛出带 code 的异常', async () => {
    const h = harness((emit) => {
      emit({ type: 'error', kind: 'http', status: 401, message: 'bad key' })
    })
    const transport = createTransport(h)
    await expect(collect(transport.stream(call))).rejects.toMatchObject({ code: 'auth', status: 401 })
  })

  it('命令本身失败也转成异常', async () => {
    const transport = createTransport({
      invokeFn: async () => {
        throw new Error('ipc down')
      },
      createChannel: <T,>() => ({ onmessage: null }) as FakeChannel<T>,
    })
    await expect(collect(transport.stream(call))).rejects.toMatchObject({ code: 'server' })
  })
})
