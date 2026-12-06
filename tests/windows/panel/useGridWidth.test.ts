import { describe, it, expect } from 'vitest'
import { nextTick, ref } from 'vue'
import type { Ref } from 'vue'
import { trackElementWidth } from '../../../src/windows/panel/useGridWidth'
import { columnWidth } from '../../../src/lib/grid'

interface FakeEl {
  clientWidth: number
}

function fakeEl(width: number): FakeEl {
  return { clientWidth: width }
}

type Observe = (
  target: FakeEl,
  cb: (width: number) => void
) => () => void

/** 靠类型断言绕开 DOM：这里只验证"跟着当前元素走"的绑定逻辑 */
function track(el: Ref<FakeEl | null>, width: Ref<number>, observe: Observe): () => void {
  return trackElementWidth(el as unknown as Ref<HTMLElement | null>, width, {
    observe: observe as never,
  })
}

describe('trackElementWidth', () => {
  it('元素刚出现时立即以它自己的 clientWidth 为准', async () => {
    const el = ref<FakeEl | null>(null)
    const width = ref(900)
    track(el, width, () => () => {})
    const first = fakeEl(200)
    el.value = first
    await nextTick()
    expect(width.value).toBe(200)
  })

  it('画布被重建后改观察新元素，行高不再卡在旧画布的宽度上', async () => {
    const el = ref<FakeEl | null>(null)
    const width = ref(900)
    const observed: FakeEl[] = []
    const unobserved: FakeEl[] = []
    const callbacks = new Map<FakeEl, (w: number) => void>()
    const stop = track(el, width, (target, cb) => {
      observed.push(target)
      callbacks.set(target, cb)
      return () => {
        unobserved.push(target)
      }
    })

    // 旧画布只在隐藏窗口的初始布局里被量到 200，之后再没收到通知
    const old = fakeEl(200)
    el.value = old
    await nextTick()
    expect(columnWidth(width.value)).toBe(16)

    const fresh = fakeEl(1068)
    el.value = fresh
    await nextTick()
    expect(observed).toEqual([old, fresh])
    expect(unobserved).toEqual([old])
    expect(columnWidth(width.value)).toBe(124.5)

    // 旧元素迟到的通知不能再把新值改回去
    callbacks.get(old)?.(0)
    expect(columnWidth(width.value)).toBe(124.5)

    stop()
    expect(unobserved).toEqual([old, fresh])
  })

  it('元素移除后清掉观察，宽度保持最后一次有效值', async () => {
    const el = ref<FakeEl | null>(null)
    const width = ref(900)
    const unobserved: FakeEl[] = []
    const stop = track(el, width, (target) => () => {
      unobserved.push(target)
    })
    const only = fakeEl(300)
    el.value = only
    await nextTick()
    el.value = null
    await nextTick()
    expect(unobserved).toEqual([only])
    expect(width.value).toBe(300)
    stop()
  })
})
