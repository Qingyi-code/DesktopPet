import { describe, expect, it } from 'vitest'
import manifest from './manifest.json'

describe('计时器集合 manifest', () => {
  it('提供两张卡，且每张只有 2×2 档位', () => {
    expect(manifest.id).toBe('com.desktoppet.stopwatch')
    expect(manifest.contributes.cards.map((card) => card.id).sort()).toEqual([
      'countdown',
      'stopwatch',
    ])
    for (const card of manifest.contributes.cards) {
      expect(card.defaultSize).toBe('small')
      expect(card.sizes).toEqual([{ id: 'small', w: 2, h: 2, label: '小' }])
    }
  })
})
