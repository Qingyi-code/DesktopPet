import { describe, expect, it, vi } from 'vitest'
import { useChat } from './useChat.js'

/** 假宿主：storage 用 Map 顶，llm 按给定分片流式吐字；gate 传入时在最后一片前挂起 */
function makeCtx(chunks, gate) {
  const storage = new Map()
  return {
    isExpanded: true,
    log: { info: () => {}, warn: () => {} },
    requestExpand: vi.fn(),
    services: {
      storage: {
        get: async (key) => storage.get(key),
        set: async (key, value) => void storage.set(key, value),
        remove: async (key) => void storage.delete(key),
      },
      files: {
        save: async () => ({ name: 'f0.jpg', mime: 'image/jpeg', url: 'blob:f0' }),
        remove: async () => {},
        url: (name) => `asset://${name}`,
      },
      llm: {
        chat: async function* () {
          for (let i = 0; i < chunks.length; i += 1) {
            if (gate && i === chunks.length - 1) await gate
            yield chunks[i]
          }
        },
      },
    },
  }
}

describe('send 的流式气泡收起', () => {
  it('回复入历史后 tail 必须为 null，否则同一份回复显示两遍', async () => {
    const chat = useChat(makeCtx(['你', '好']))
    await chat.init()
    chat.draft = '嗨'
    await chat.send()

    const assistants = chat.history.filter((m) => m.role === 'assistant')
    expect(assistants).toHaveLength(1)
    expect(assistants[0].content).toBe('你好')
    expect(chat.tail).toBeNull()
  })

  it('停止后答案入库一次，tail 只留「（已停止）」指示', async () => {
    // 可控门：第二片吐出前挂起，stop 稳定落在两片之间
    let openGate
    const gate = new Promise((resolve) => {
      openGate = resolve
    })
    const ctx = makeCtx(['部分', '，更多'], gate)
    const chat = useChat(ctx)
    await chat.init()
    chat.draft = '嗨'
    const done = chat.send()
    await vi.waitFor(() => expect(chat.tail?.text).toBe('部分'))
    chat.onSendClick()
    openGate()
    await done

    const assistants = chat.history.filter((m) => m.role === 'assistant')
    expect(assistants).toHaveLength(1)
    expect(assistants[0].content).toBe('部分')
    expect(chat.tail).toEqual({ kind: 'stopped', text: '（已停止）' })
  })
})
