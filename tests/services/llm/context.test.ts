import { expect, it } from 'vitest'
import { applyContext } from '../../../src/services/llm/context'

const sys = { role: 'system' as const, content: 's' }
const u1 = { role: 'user' as const, content: '1' }
const a = { role: 'assistant' as const, content: 'a' }
const u2 = { role: 'user' as const, content: '2' }

it('0 只留 system 与最后一条', () => {
  expect(applyContext([sys, u1, a, u2], 0)).toEqual([sys, u2])
})

it('1 只留最后一条历史，开头的 assistant 去掉', () => {
  expect(applyContext([sys, u1, a, u2], 1)).toEqual([sys, u2])
})

it('2 留最近两条历史', () => {
  expect(applyContext([sys, u1, a, u2], 2)).toEqual([sys, u1, a, u2])
})

it('不传或非有限数字不裁剪', () => {
  expect(applyContext([sys, u1, a, u2], undefined)).toEqual([sys, u1, a, u2])
  expect(applyContext([sys, u1, a, u2], Number.NaN)).toEqual([sys, u1, a, u2])
})

it('system 无论在哪都保留，越界夹到 0–100', () => {
  expect(applyContext([u1, sys, a, u2], 0)).toEqual([sys, u2])
  expect(applyContext([sys, u1, a, u2], 999)).toEqual([sys, u1, a, u2])
})
