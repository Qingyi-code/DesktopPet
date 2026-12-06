import { expect, it } from 'vitest'
import {
  CONTEXT_OPTIONS,
  createModel,
  normalizeActiveId,
  normalizeContextMessages,
  normalizeLlmModels,
  normalizeThinking,
  toModelInfo,
} from '../../../src/services/llm/models'

it('旧 llm 字段迁成 default 模型', () => {
  const models = normalizeLlmModels(undefined, {
    baseUrl: 'http://old/v1',
    model: 'm',
    temperature: 1.2,
    maxTokens: 9,
  })
  expect(models).toEqual([
    {
      id: 'default',
      name: 'OpenAI',
      type: 'openai',
      baseUrl: 'http://old/v1',
      model: 'm',
      temperature: 1.2,
      maxTokens: 9,
    },
  ])
})

it('显式空数组保持为空', () => {
  expect(normalizeLlmModels([], null)).toEqual([])
})

it('坏项补名字、去重、夹数值', () => {
  const models = normalizeLlmModels(
    [
      { id: 'a', name: '', type: 'shijiang', baseUrl: 'http://s' },
      { id: 'a', name: '重复', type: 'openai' },
      { id: '', name: '无 id', type: 'openai' },
      { id: 'b', name: 'B', type: 'openai', temperature: 9, maxTokens: 0 },
    ],
    null
  )
  expect(models.map((m) => m.id)).toEqual(['a', 'b'])
  expect(models[0]).toMatchObject({ type: 'shijiang', name: '未命名模型', baseUrl: 'http://s' })
  expect(models[1]).toMatchObject({ temperature: 2, maxTokens: 1 })
})

it('activeId 不在列表时落到第一条', () => {
  const models = [createModel('openai', 'a'), createModel('openai', 'b')]
  expect(normalizeActiveId('missing', models)).toBe('a')
  expect(normalizeActiveId(null, models)).toBe('a')
  expect(normalizeActiveId('b', models)).toBe('b')
  expect(normalizeActiveId('a', [])).toBeNull()
})

it('思考与上下文归一化', () => {
  expect(normalizeThinking('high', ['off'])).toBe('off')
  expect(normalizeThinking('high', ['off', 'high'])).toBe('high')
  expect(normalizeContextMessages(12)).toBe(10)
  expect(normalizeContextMessages(18)).toBe(20)
  expect(normalizeContextMessages(-3)).toBe(0)
  expect(normalizeContextMessages('x')).toBe(40)
  expect(CONTEXT_OPTIONS).toEqual([0, 5, 10, 20, 40])
})

it('能力按类型给出', () => {
  const openai = toModelInfo(createModel('openai', 'a'), 'a')
  expect(openai).toMatchObject({
    active: true,
    capabilities: { streaming: true, context: true, images: true },
  })
  expect(openai.capabilities.thinking).toEqual(['off', 'low', 'medium', 'high'])
  const shijiang = toModelInfo(createModel('shijiang', 's'), 'a')
  expect(shijiang).toMatchObject({
    active: false,
    capabilities: { streaming: false, context: false, images: true, thinking: [] },
  })
})
