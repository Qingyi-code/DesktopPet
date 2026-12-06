import { expect, it } from 'vitest'
import {
  createDraft,
  draftOf,
  draftToModel,
  nextActiveId,
  removeModel,
  shouldClearKey,
  upsertModel,
  validateDraft,
  withType,
} from '../../../src/windows/settings/llm-model'
import { createModel } from '../../../src/services/llm/models'

it('新建草稿带默认值', () => {
  expect(createDraft('openai', 'id-1')).toMatchObject({
    id: 'id-1',
    type: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
  })
})

it('切换类型保留 id 与名字，重置地址', () => {
  const next = withType(createDraft('openai', 'id-1'), 'shijiang')
  expect(next).toMatchObject({ id: 'id-1', type: 'shijiang', baseUrl: 'http://127.0.0.1:7863' })
})

it('校验名称、地址与 OpenAI 模型名', () => {
  expect(validateDraft({ ...createDraft('openai', 'a'), name: ' ' })).toMatch(/名字/)
  expect(validateDraft({ ...createDraft('openai', 'a'), baseUrl: 'ftp://x' })).toMatch(/http/)
  expect(validateDraft({ ...createDraft('openai', 'a'), model: '' })).toMatch(/模型名/)
  expect(validateDraft(createDraft('openai', 'a'))).toBeNull()
})

it('编辑替换、删除与 active 回退', () => {
  const a = createModel('openai', 'a')
  const b = createModel('openai', 'b')
  expect(upsertModel([a], b).map((m) => m.id)).toEqual(['a', 'b'])
  expect(upsertModel([a, b], { ...a, name: 'A2' })[0].name).toBe('A2')
  expect(removeModel([a, b], 'a').map((m) => m.id)).toEqual(['b'])
  expect(nextActiveId([a, b], 'a')).toBe('a')
  expect(nextActiveId([b], 'a')).toBe('b')
  expect(nextActiveId([], 'a')).toBeNull()
})

it('草稿转模型时夹数值', () => {
  const model = draftToModel({ ...createDraft('openai', 'a'), temperature: 9, maxTokens: 0 })
  expect(model).toMatchObject({ temperature: 2, maxTokens: 1 })
})

it('诗酱草稿只输出类型自己的字段', () => {
  const draft = draftOf(createModel('shijiang', 's'))
  expect(draft).toMatchObject({ type: 'shijiang', baseUrl: 'http://127.0.0.1:7863' })
  const model = draftToModel({ ...draft, baseUrl: 'http://127.0.0.1:7863/' })
  expect(model).toEqual({
    id: 's',
    name: '诗酱',
    type: 'shijiang',
    baseUrl: 'http://127.0.0.1:7863/',
  })
})

it('换类型要清掉旧密钥：OpenAI Key 不能当诗酱访问码', () => {
  const openai = createModel('openai', 'a')
  const shijiang = createModel('shijiang', 'a')
  expect(shouldClearKey(openai, shijiang, false)).toBe(true)
  expect(shouldClearKey(openai, createModel('openai', 'a'), false)).toBe(false)
  expect(shouldClearKey(null, shijiang, false)).toBe(false)
  expect(shouldClearKey(openai, openai, true)).toBe(true)
})
