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

describe('助理 CRUD', () => {
  it('新建助理落 files 与 assistants 键', async () => {
    const ctx = makeCtx([])
    const chat = useChat(ctx)
    await chat.init()
    const ok = await chat.saveAssistant({ name: '写手', prompt: '你是写手' }, { type: 'image/jpeg', size: 100 })
    expect(ok).toBe(true)
    const created = chat.assistants[chat.assistants.length - 1]
    expect(created.name).toBe('写手')
    expect(created.avatar).toBe('f0.jpg')
    expect(ctx.savedFiles).toContain('jpg')
    const stored = await ctx.services.storage.get('assistants')
    expect(stored.map((a) => a.id)).toEqual(chat.assistants.map((a) => a.id))
  })

  it('编辑默认助理写回 assistants 键', async () => {
    const ctx = makeCtx([])
    const chat = useChat(ctx)
    await chat.init()
    const ok = await chat.saveAssistant({ id: 'default', name: '小助手', prompt: '新词' })
    expect(ok).toBe(true)
    expect(chat.currentAssistant().name).toBe('小助手')
    const stored = await ctx.services.storage.get('assistants')
    expect(stored.find((a) => a.id === 'default').name).toBe('小助手')
  })

  it('助理满 20 挡新建并提示', async () => {
    const ctx = makeCtx([])
    await ctx.services.storage.set(
      'assistants',
      Array.from({ length: 19 }, (_, i) => ({ id: `a${i}`, name: `n${i}`, prompt: 'p' }))
    )
    const chat = useChat(ctx)
    await chat.init()
    const ok = await chat.saveAssistant({ name: '超出', prompt: 'p' })
    expect(ok).toBe(false)
    expect(chat.notice).toBe('助理太多了，删掉一些再新建')
    expect(chat.assistants).toHaveLength(20)
  })

  it('换头像回收旧文件', async () => {
    const ctx = makeCtx([])
    await ctx.services.storage.set('assistants', [{ id: 'a', name: 'n', prompt: 'p', avatar: 'old.jpg' }])
    const chat = useChat(ctx)
    await chat.init()
    await chat.saveAssistant({ id: 'a', name: 'n', prompt: 'p' }, { type: 'image/jpeg', size: 100 })
    expect(ctx.removedFiles).toContain('old.jpg')
  })

  it('删除助理级联回收会话与文件，default 不可删', async () => {
    const ctx = makeCtx([])
    await ctx.services.storage.set('assistants', [{ id: 'a1', name: '写手', prompt: 'p', avatar: 'av.jpg' }])
    await ctx.services.storage.set('conversations', [
      { id: 'c1', title: 't', createdAt: 1, updatedAt: 2, assistantId: 'a1', files: ['pic1.jpg'] },
      { id: 'c2', title: 't', createdAt: 2, updatedAt: 1, assistantId: 'a1' },
    ])
    await ctx.services.storage.set('conv:c1', [])
    const chat = useChat(ctx)
    await chat.init()
    expect(chat.currentAssistantId).toBe('a1')
    chat.removeAssistantById('a1')
    expect(chat.assistants.map((a) => a.id)).toEqual(['default'])
    expect(ctx.removedFiles).toContain('pic1.jpg')
    expect(ctx.removedFiles).toContain('av.jpg')
    expect(ctx.removedKeys).toContain('conv:c1')
    expect(ctx.removedKeys).toContain('conv:c2')
    expect(ctx.savedKeys).toContain('conversations')
    expect(chat.currentAssistantId).toBe('default')

    const before = [...chat.assistants]
    chat.removeAssistantById('default')
    expect(chat.assistants).toEqual(before)
  })
})

describe('最终审查修复', () => {
  it('面板的两次点击删除经由 armDelete 走级联删除', async () => {
    const ctx = makeCtx([])
    await ctx.services.storage.set('assistants', [{ id: 'a1', name: '写手', prompt: 'p', avatar: 'av.jpg' }])
    await ctx.services.storage.set('conversations', [
      { id: 'c1', title: 't', createdAt: 1, updatedAt: 2, assistantId: 'a1', files: ['pic1.jpg'] },
    ])
    const chat = useChat(ctx)
    await chat.init()
    chat.armDelete('assist:a1')
    expect(chat.armedId).toBe('assist:a1')
    chat.armDelete('assist:a1')
    expect(chat.assistants.map((a) => a.id)).toEqual(['default'])
    expect(ctx.removedFiles).toContain('pic1.jpg')
    expect(ctx.removedFiles).toContain('av.jpg')
    expect(ctx.removedKeys).toContain('conv:c1')
  })

  it('会话满时切到无会话的助理：回退助理选择，不串提示词', async () => {
    const ctx = makeCtx([])
    const convs = Array.from({ length: 30 }, (_, i) => ({
      id: `c${i}`,
      title: 't',
      createdAt: i,
      updatedAt: i,
      assistantId: 'default',
    }))
    await ctx.services.storage.set('conversations', convs)
    const chat = useChat(ctx)
    await chat.init()
    chat.assistants.push({ id: 'a1', name: '写手', prompt: '你是写手', avatar: null })
    chat.switchAssistant('a1')
    expect(chat.currentAssistantId).toBe('default')
    expect(chat.notice).toBe('会话太多了，删掉一些再新建')
    expect(chat.index.find((c) => c.id === chat.currentId).assistantId).toBe('default')
  })
})
