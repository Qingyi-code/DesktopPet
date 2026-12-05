import { describe, expect, it } from 'vitest'
import { useChat } from './useChat.js'
import { makeCtx } from './test-helpers.js'

describe('助理 store', () => {
  it('init 装载助理并按最近会话恢复选中的助理', async () => {
    const ctx = makeCtx([])
    await ctx.services.storage.set('assistants', [{ id: 'a1', name: '写手', prompt: '你是写手' }])
    await ctx.services.storage.set('conversations', [
      { id: 'c1', title: 't', createdAt: 1, updatedAt: 5, assistantId: 'a1' },
    ])
    const chat = useChat(ctx)
    await chat.init()
    expect(chat.assistants.map((a) => a.id)).toEqual(['default', 'a1'])
    expect(chat.currentAssistantId).toBe('a1')
    expect(chat.currentAssistant().name).toBe('写手')
  })

  it('切换到无会话的助理：自动新建空会话并挂到该助理', async () => {
    const chat = useChat(makeCtx([]))
    await chat.init()
    chat.assistants.push({ id: 'a1', name: '写手', prompt: '你是写手', avatar: null })
    chat.switchAssistant('a1')
    expect(chat.currentAssistantId).toBe('a1')
    expect(chat.assistantMenuOpen).toBe(false)
    const created = chat.index.find((c) => c.assistantId === 'a1')
    expect(created).toBeTruthy()
    expect(chat.currentId).toBe(created.id)
    expect(chat.history).toEqual([])
  })

  it('busy 时切助理被挡下（防提示词串进旧会话）', async () => {
    const chat = useChat(makeCtx([]))
    await chat.init()
    chat.assistants.push({ id: 'a1', name: '写手', prompt: 'p', avatar: null })
    chat.busy = true
    chat.assistantMenuOpen = true
    chat.switchAssistant('a1')
    expect(chat.assistantMenuOpen).toBe(false)
    expect(chat.currentAssistantId).toBe('default')
  })

  it('createConversation 挂当前助理；migrateLegacy 迁出的会话挂 default', async () => {
    const ctx = makeCtx([])
    await ctx.services.storage.set('history', [{ role: 'user', content: '旧消息' }])
    const chat = useChat(ctx)
    await chat.init()
    expect(chat.index[0].assistantId).toBe('default')
    chat.assistants.push({ id: 'a1', name: '写手', prompt: 'p', avatar: null })
    chat.currentAssistantId = 'a1'
    chat.createConversation()
    expect(chat.index[0].assistantId).toBe('a1')
  })

  it('send 用当前助理的提示词', async () => {
    const ctx = makeCtx(['好'])
    const chat = useChat(ctx)
    await chat.init()
    chat.assistants.push({ id: 'a1', name: '写手', prompt: '你是写手', avatar: null })
    chat.switchAssistant('a1')
    chat.draft = '嗨'
    await chat.send()
    expect(ctx.llmCalls[0][0]).toEqual({ role: 'system', content: '你是写手' })
  })
})
