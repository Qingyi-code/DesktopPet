<template>
  <div class="dp-card-host">
    <span v-if="useFallback" class="dp-card-title">{{ card?.title ?? '' }}</span>
    <div v-show="!useFallback" ref="hostEl" class="dp-card-host-inner"></div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createCardContext } from '../lib/card-context'
import type { CardContextHandle } from '../lib/card-context'
import type { CardSize } from '../lib/plugin-api'
import type { CardSpec } from '../lib/grid'
import { getCardModule } from '../services/plugin-runtime'

const props = defineProps<{
  card: CardSpec | null
  instanceId: string
  instanceIndex: number
  sizeId: string
  cols: number
  rows: number
}>()

const hostEl = ref<HTMLDivElement | null>(null)
/** 没有可执行模块时（示例卡、插件加载失败）由宿主画标题 */
const useFallback = ref(true)

let handle: CardContextHandle | null = null
let pluginCleanup: (() => void) | null = null
let observer: ResizeObserver | null = null
let disposed = false
/** 异步挂载期间卡片被换掉/卸载时，用它作废旧的那次挂载 */
let token = 0

function measure(): CardSize {
  const rect = hostEl.value?.getBoundingClientRect()
  return {
    sizeId: props.sizeId,
    width: rect?.width ?? 0,
    height: rect?.height ?? 0,
    cols: props.cols,
    rows: props.rows,
  }
}

function teardown(): void {
  token += 1
  observer?.disconnect()
  observer = null
  pluginCleanup?.()
  pluginCleanup = null
  handle?.dispose()
  handle = null
}

async function mountCard(): Promise<void> {
  teardown()
  const card = props.card
  if (!card || !hostEl.value) {
    useFallback.value = true
    return
  }

  const myToken = token
  const module = await getCardModule(card)
  if (disposed || myToken !== token) return
  if (!module) {
    useFallback.value = true
    return
  }

  // 先让它可见再量尺寸：display:none 的元素量出来是 0，插件会以为自己被压扁了
  useFallback.value = false
  await nextTick()

  const host = hostEl.value
  if (disposed || myToken !== token || !host) return

  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  shadow.replaceChildren()
  const root = document.createElement('div')
  root.id = 'dp-card-root'
  root.style.width = '100%'
  root.style.height = '100%'
  shadow.append(root)

  handle = createCardContext({
    pluginId: card.pluginId,
    cardId: card.cardId,
    instanceId: props.instanceId,
    instanceIndex: props.instanceIndex,
    initialSize: measure(),
  })

  const result = module.mount(root, handle.ctx)
  pluginCleanup = () => {
    if (typeof result === 'function') result()
  }

  // 尺寸以实测为准，不用网格的 w/h 反推像素，否则会和真实布局差几个像素
  observer = new ResizeObserver(() => {
    handle?.updateSize(measure())
  })
  observer.observe(host)
}

watch(
  () => [props.card?.key, props.sizeId],
  () => {
    void mountCard()
  }
)

watch(
  () => [props.cols, props.rows],
  () => {
    handle?.updateSize(measure())
  }
)

onMounted(() => {
  void mountCard()
})

onBeforeUnmount(() => {
  disposed = true
  teardown()
})
</script>

<style>
.dp-card-host {
  position: relative;
  width: 100%;
  height: 100%;
}

.dp-card-host-inner {
  width: 100%;
  height: 100%;
}
</style>
