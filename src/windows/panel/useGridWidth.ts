import { onBeforeUnmount, ref, watch } from 'vue'
import type { Ref } from 'vue'

export interface TrackWidthOptions {
  /** 观察元素宽度，变化时回调最新值；返回取消观察的函数。缺省用 ResizeObserver */
  observe?: (target: HTMLElement, onChange: (width: number) => void) => () => void
}

const observeWithResizeObserver: NonNullable<TrackWidthOptions['observe']> = (
  target,
  onChange
) => {
  const observer = new ResizeObserver((entries) => {
    const entry = entries[0]
    if (entry) onChange(entry.contentRect.width)
  })
  observer.observe(target)
  return () => observer.disconnect()
}

/**
 * 让 `width` 跟着 `el` 当前指向的元素走。
 *
 * 只在 onMounted 里观察一次是不够的：画布随路由切换、条件渲染被重建后模板 ref 会指向
 * 新元素，旧元素再也收不到尺寸通知，rowHeight 就卡在旧画布量到的宽度上。
 */
export function trackElementWidth(
  el: Ref<HTMLElement | null>,
  width: Ref<number>,
  options: TrackWidthOptions = {}
): () => void {
  const observe = options.observe ?? observeWithResizeObserver
  let current: HTMLElement | null = null
  let unobserve: (() => void) | null = null

  const bind = (target: HTMLElement | null) => {
    unobserve?.()
    unobserve = null
    current = target
    if (!target) return
    width.value = target.clientWidth
    unobserve = observe(target, (next) => {
      // 旧元素迟到的通知不能把新值改回去
      if (current !== target) return
      width.value = next
    })
  }

  const stopWatch = watch(el, bind, { flush: 'sync' })
  bind(el.value)

  return () => {
    stopWatch()
    unobserve?.()
    unobserve = null
    current = null
  }
}

/**
 * 跟踪网格容器的可用宽度（已排除 padding）。
 * 单元格正方形的前提是 rowHeight 跟着这个宽度走，所以不能用固定值。
 */
export function useGridWidth(el: Ref<HTMLElement | null>): Ref<number> {
  const width = ref(900)
  onBeforeUnmount(trackElementWidth(el, width))
  return width
}
