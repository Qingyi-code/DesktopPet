import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Ref } from 'vue'

/**
 * 跟踪网格容器的可用宽度（已排除 padding）。
 * 单元格正方形的前提是 rowHeight 跟着这个宽度走，所以不能用固定值。
 */
export function useGridWidth(el: Ref<HTMLElement | null>): Ref<number> {
  const width = ref(900)
  let observer: ResizeObserver | null = null

  onMounted(() => {
    const target = el.value
    if (!target) return
    width.value = target.clientWidth
    observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) width.value = entry.contentRect.width
    })
    observer.observe(target)
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = null
  })

  return width
}
