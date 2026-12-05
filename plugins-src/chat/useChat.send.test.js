import { describe, expect, it, vi } from 'vitest'
import { useChat } from './useChat.js'
import { makeCtx } from './test-helpers.js'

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

describe('模型、思考与上下文', () => {
  it('send 把模型、思考、上下文交给宿主', async () => {
    const ctx = makeCtx(['好'])
    const chat = useChat(ctx)
    await chat.init()
    chat.setModel('m2')
    chat.draft = '嗨'
    await chat.send()
    expect(ctx.llmRequests[0]).toMatchObject({ modelId: 'm2', contextMessages: 40 })
    expect(ctx.llmRequests[0].thinking).toBeUndefined()
  })
})
