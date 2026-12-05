import { expect, it } from 'vitest'
import {
  applyModelDefaults,
  CONTEXT_OPTIONS,
  DEFAULT_CONTEXT_MESSAGES,
  errorText,
  loadConversations,
  newConversation,
  updateConversationSettings,
} from './chat-core.js'

const openai = {
  id: 'm1',
  name: 'OpenAI',
  type: 'openai',
  active: true,
  capabilities: { streaming: true, thinking: ['off', 'low', 'medium', 'high'], context: true, images: true },
}
const shijiang = {
  id: 'm2',
  name: '诗酱',
  type: 'shijiang',
  active: false,
  capabilities: { streaming: false, thinking: [], context: false, images: true },
}

it('会话缺字段时补默认值', () => {
  const [conv] = loadConversations([{ id: 'c', title: 't', createdAt: 1, updatedAt: 1 }])
  expect(conv).toMatchObject({ thinking: 'off', contextMessages: 40 })
})

it('newConversation 带模型选择', () => {
  expect(newConversation('c', 1, 'default', { modelId: 'm2', thinking: 'high', contextMessages: 10 }))
    .toMatchObject({ modelId: 'm2', thinking: 'high', contextMessages: 10 })
})

it('改模型设置不碰 updatedAt', () => {
  const index = [
    {
      id: 'c',
      title: 't',
      createdAt: 1,
      updatedAt: 5,
      assistantId: 'default',
      thinking: 'off',
      contextMessages: 40,
    },
  ]
  const next = updateConversationSettings(index, 'c', { modelId: 'm1' })
  expect(next[0]).toMatchObject({ modelId: 'm1', updatedAt: 5 })
})

it('删掉的模型回落到使用中，思考保留或清成 off', () => {
  const index = [
    { id: 'c', title: 't', createdAt: 1, updatedAt: 1, modelId: 'gone', thinking: 'high', contextMessages: 40 },
  ]
  const [fallback] = applyModelDefaults(index, [openai, shijiang])
  expect(fallback).toMatchObject({ modelId: 'm1', thinking: 'high' })

  const [shijiangConv] = applyModelDefaults([{ ...index[0], modelId: 'm2' }], [openai, shijiang])
  expect(shijiangConv).toMatchObject({ modelId: 'm2', thinking: 'off' })

  const [kept] = applyModelDefaults(index, [])
  expect(kept).toMatchObject({ modelId: 'gone', thinking: 'off', contextMessages: 40 })
})

it('上下文与思考常量', () => {
  expect(CONTEXT_OPTIONS).toEqual([0, 5, 10, 20, 40])
  expect(DEFAULT_CONTEXT_MESSAGES).toBe(40)
  expect(errorText('rate-limit')).toBe('请求次数用完了或太频繁，稍后再试')
})

it('config 有具体原因时用宿主的说法，别一律让人去配置', () => {
  expect(errorText('config', '用户关闭了插件调用模型')).toContain('用户关闭了插件调用模型')
  expect(errorText('config')).toBe('请先在 设置 → 模型 里配置接口地址与 Key')
})
