import { expect, it } from 'vitest'
import manifest from './manifest.json'

it('weather 身份归位：id 与 cardId 保持用户布局兼容', () => {
  expect(manifest.id).toBe('com.desktoppet.weather')
  expect(manifest.contributes.cards.map((c) => c.id)).toEqual(['weather'])
})
