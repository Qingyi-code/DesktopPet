import { describe, it, expect } from 'vitest'
import {
  FALLBACK_CONFIG,
  canTransition,
  parseStateConfig,
  resolveTrigger,
} from '../../src/pet/state-machine'

const goodRaw = {
  initial: 'idle',
  states: {
    idle: { clip: 'idle', loop: true, priority: 0, interruptible: true },
    happy: {
      clip: 'happy',
      loop: false,
      priority: 2,
      next: 'idle',
      durationMs: 900,
      interruptible: true,
    },
  },
  rules: [{ from: 'idle', trigger: 'click', to: 'happy' }],
}
const good = parseStateConfig(goodRaw).config

describe('parseStateConfig', () => {
  it('loop:false 缺 durationMs 时按循环处理并 warning', () => {
    const { config, warnings } = parseStateConfig({
      initial: 'idle',
      states: {
        idle: { clip: 'idle', loop: true, priority: 0, interruptible: true },
        click: { clip: 'click', loop: false, priority: 2, interruptible: false },
      },
      rules: [],
    })
    expect(config.states.click.loop).toBe(true)
    expect(warnings.some((w) => w.includes('click'))).toBe(true)
  })

  it('initial 指向不存在的状态时用第一个状态', () => {
    const { config, warnings } = parseStateConfig({ ...goodRaw, initial: 'nope' })
    expect(config.initial).toBe('idle')
    expect(warnings.length).toBe(1)
  })

  it('结构损坏整体回落 FALLBACK_CONFIG', () => {
    expect(parseStateConfig('{{{').config).toEqual(FALLBACK_CONFIG)
    expect(parseStateConfig({ initial: 'idle', states: {} }).config).toEqual(FALLBACK_CONFIG)
  })

  it('非法 next 与 idleRotate 序列会被过滤', () => {
    const { config, warnings } = parseStateConfig({
      ...goodRaw,
      states: {
        ...goodRaw.states,
        happy: { ...goodRaw.states.happy, next: 'gone' },
      },
      idleRotate: { everyMs: [8000, 15000], sequence: ['idle', 'gone'] },
    })
    expect(config.states.happy.next).toBeUndefined()
    expect(config.idleRotate?.sequence).toEqual(['idle'])
    expect(warnings.length).toBeGreaterThan(0)
  })
})

describe('canTransition', () => {
  it('按优先级和可打断规则判定', () => {
    const busy = { clip: 'a', loop: true, priority: 2, interruptible: false }
    const same = { clip: 'b', loop: true, priority: 2, interruptible: true }
    expect(canTransition(busy, same)).toBe(false)
    expect(canTransition({ ...busy, interruptible: true }, same)).toBe(true)
    // 同优先级只看当前状态是否可打断，不看下个状态自己的 interruptible
    expect(canTransition(same, busy)).toBe(true)
    expect(canTransition(busy, { ...same, priority: 3 })).toBe(true)
    expect(canTransition({ ...busy, priority: 3 }, same)).toBe(false)
  })
})

describe('resolveTrigger', () => {
  it('找不到规则返回 null', () => {
    expect(resolveTrigger(good, 'idle', 'click')).toBe('happy')
    expect(resolveTrigger(good, 'idle', 'nope')).toBeNull()
  })
})
