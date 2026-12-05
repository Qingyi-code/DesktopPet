import { Channel, invoke } from '@tauri-apps/api/core'
import type { LlmError } from '../../lib/plugin-api'
import { toLlmError } from './errors'
import { mapFailure } from './openai'

/** 请求形状由模型类型决定：OpenAI 走 SSE，诗酱整包返回 */
export type LlmEndpoint = 'chat_completions' | 'chat' | 'chat_image'

export interface LlmCall {
  id: string
  /** Rust 按它查地址与 Key */
  modelId: string
  endpoint: LlmEndpoint
  /** 只有请求体：地址与 Key 由 Rust 从设置里取，渲染进程无权指定 */
  body: Record<string, unknown>
}

/** Rust 侧 `LlmEvent` 的形状，`type` 是 serde 的 tag */
type LlmEvent =
  | { type: 'delta'; data: string }
  | { type: 'end' }
  | { type: 'error'; kind: string; status: number | null; message: string }

export interface LlmTransport {
  stream(call: LlmCall): AsyncIterable<string>
}

export interface LlmChannel<T> {
  onmessage: ((message: T) => void) | null
}

export type ChannelFactory = <T>() => LlmChannel<T>

export interface TransportDeps {
  invokeFn?: (command: string, args: Record<string, unknown>) => Promise<unknown>
  createChannel?: ChannelFactory
}

type Item = string | null | Error

/** 推入式队列：通道事件可能早于消费者下一次 `next()` 到达 */
function createQueue() {
  const items: Item[] = []
  const waiters: ((item: Item) => void)[] = []
  let closed = false
  return {
    push(item: Item) {
      if (closed) return
      const waiter = waiters.shift()
      if (waiter) waiter(item)
      else items.push(item)
    },
    next(): Promise<Item> {
      const buffered = items.shift()
      if (buffered !== undefined) return Promise.resolve(buffered)
      if (closed) return Promise.resolve(null)
      return new Promise((resolve) => waiters.push(resolve))
    },
    close() {
      closed = true
    },
  }
}

/**
 * `invoke` + `Channel` → 异步迭代器。`break` 或抛错都会走 `finally`，
 * 那里调 `llm_abort`，否则 Rust 会一直读到流结束、继续消耗额度。
 */
export function createTransport(deps: TransportDeps = {}): LlmTransport {
  const invokeFn =
    deps.invokeFn ??
    ((command: string, args: Record<string, unknown>) => invoke(command, args as never))
  const createChannel =
    deps.createChannel ?? ((<T,>() => new Channel<T>() as LlmChannel<T>) as ChannelFactory)

  return {
    async *stream(call: LlmCall): AsyncIterable<string> {
      const channel = createChannel<LlmEvent>()
      const queue = createQueue()
      channel.onmessage = (event) => {
        if (event.type === 'delta') queue.push(event.data)
        else if (event.type === 'end') queue.push(null)
        else queue.push(mapFailure(event.kind, event.status, event.message))
      }

      try {
        await invokeFn('llm_request', { call, onEvent: channel })
      } catch (err) {
        queue.push(toLlmError(err) as LlmError)
      }

      try {
        for (;;) {
          const item = await queue.next()
          if (item === null) return
          if (item instanceof Error) throw item
          yield item
        }
      } finally {
        queue.close()
        try {
          await invokeFn('llm_abort', { id: call.id })
        } catch {
          // 请求已经结束：中止失败没有意义
        }
      }
    },
  }
}
