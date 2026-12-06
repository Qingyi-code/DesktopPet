import { expect, it } from 'vitest'
import manifest from './manifest.json'

it('weather 身份归位：id 与 cardId 保持用户布局兼容', () => {
  expect(manifest.id).toBe('com.desktoppet.weather')
  expect(manifest.contributes.cards.map((c) => c.id)).toEqual(['weather'])
  // 档位 id 与旧安装版一致：已存布局里的 sizeId 必须继续命中
  expect(manifest.contributes.cards[0].sizes.map((s) => s.id)).toEqual(['wide', 'tall'])
})
