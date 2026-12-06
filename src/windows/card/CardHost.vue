<template>
  <div class="dp-card-host">
    <CardPlaceholder
      v-if="placeholder"
      :state="placeholder"
      :title="card?.title ?? '卡片不可用'"
      :message="failureMessage"
      @focus="focusExistingWindow"
      @retry="retryMount"
    />
    <span v-else-if="useFallback" class="dp-card-title">{{ card?.title ?? '' }}</span>
    <div v-show="!placeholder && !useFallback" ref="hostEl" class="dp-card-host-inner"></div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { createCardContext } from '../../lib/card-context'
import type { CardContextHandle } from '../../lib/card-context'
import type { CardSize, ExpandOptions, ExpandResult } from '../../lib/plugin-api'
import type { CardSpec } from '../../lib/grid'
import CardPlaceholder from './CardPlaceholder.vue'
import { loadCardModule, resetPluginActivation } from '../../services/plugin-runtime'
import {
  isCardWindowExpanded,
  requestExpand as requestCardWindow,
  subscribeCardWindows,
} from '../../services/card-windows'

const props = defineProps<{
  card: CardSpec | null
  instanceId: string
  instanceIndex: number
  sizeId: string
  cols: number
  rows: number
  /** 本组件本身就活在组件窗口里（§8.4.3 的 isExpanded） */
  inCardWindow?: boolean
  /** 面板里该实例已转移到独立窗口：本卡片不再 mount 插件 */
  expanded?: boolean
}>()

const hostEl = ref<HTMLDivElement | null>(null)
/** 没有可执行模块时（示例卡、插件加载失败）由宿主画标题 */
const useFallback = ref(true)
/** 占位态：'expanded' 已开窗，'failed' 加载失败 */
const placeholder = ref<'expanded' | 'failed' | null>(null)
const failureMessage = ref('')

let handle: CardContextHandle | null = null
let pluginCleanup: (() => void) | null = null
let observer: ResizeObserver | null = null
let unsubscribeWindows: (() => void) | null = null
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
  unsubscribeWindows?.()
  unsubscribeWindows = null
  // 先让插件自己收尾，再销毁 ctx：反过来插件会在已清空的订阅表上收尾
  pluginCleanup?.()
  pluginCleanup = null
  handle?.dispose()
  handle = null
}

async function mountCard(): Promise<void> {
  teardown()
  const card = props.card
  if (!card) {
    // 布局条目还在，但插件已经从目录里消失：占位提示，不把旧条目标成正常卡片
    placeholder.value = 'failed'
    failureMessage.value = '插件已卸载'
    useFallback.value = false
    return
  }
  if (!hostEl.value) {
    placeholder.value = null
    useFallback.value = true
    return
  }

  // 已转移到独立窗口：面板里什么都不 mount（§8.1 转移，不镜像）
  if (props.expanded) {
    placeholder.value = 'expanded'
    useFallback.value = false
    return
  }

  const myToken = token
  const loaded = await loadCardModule(card)
  if (disposed || myToken !== token) return

  if (loaded.status === 'no-code') {
    placeholder.value = null
    useFallback.value = true
    return
  }
  if (loaded.status === 'failed') {
    placeholder.value = 'failed'
    failureMessage.value = loaded.error ?? ''
    useFallback.value = false
    return
  }

  const module = loaded.module
  if (!module) return
  placeholder.value = null
  failureMessage.value = ''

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
    isExpanded: props.inCardWindow === true || isCardWindowExpanded(props.instanceId),
    // 同一插件的所有卡片共用一份事件总线与宠物服务（§8.5）
    events: loaded.services?.events,
    pet: loaded.services?.pet,
    notify: loaded.services?.notify,
    commands: loaded.services?.commands,
    requestExpand: props.inCardWindow
      ? // 已经在独立窗口里，再请求一次等价于聚焦自己
        async (): Promise<ExpandResult> => {
          await getCurrentWindow().setFocus().catch(() => undefined)
          return { ok: true }
        }
      : (opts?: ExpandOptions) => requestCardWindow(card, props.instanceId, opts),
  })

  const result = module.mount(root, handle.ctx)
  pluginCleanup = () => {
    if (typeof result === 'function') result()
  }

  // 窗口开/关只改 ctx.isExpanded 并通知插件，不在这里重挂载：
  // 卸载由父组件的 expanded 变化驱动（Task 6），两条路都重挂会 mount 两次
  unsubscribeWindows = subscribeCardWindows((id, expanded) => {
    if (id === props.instanceId) handle?.setExpanded(expanded)
  })

  // 尺寸以实测为准，不用网格的 w/h 反推像素，否则会和真实布局差几个像素
  observer = new ResizeObserver(() => {
    handle?.updateSize(measure())
  })
  observer.observe(host)
}

/** 占位上的"点击聚焦"：窗口已开时 requestExpand 只做 setFocus */
async function focusExistingWindow(): Promise<void> {
  const card = props.card
  if (!card) return
  await requestCardWindow(card, props.instanceId)
}

function retryMount(): void {
  const card = props.card
  if (card) resetPluginActivation(card.pluginId)
  void mountCard()
}

watch(
  () => [props.card?.key, props.sizeId, props.expanded],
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
