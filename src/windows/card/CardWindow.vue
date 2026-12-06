<template>
  <div class="card-window">
    <CardHost
      v-if="card"
      :card="card"
      :instance-id="instanceId"
      :instance-index="0"
      :size-id="sizeId"
      :cols="CARD_CONTENT_COLS"
      :rows="CARD_CONTENT_COLS"
      in-card-window
    />
    <p v-else class="card-window-empty">{{ emptyText }}</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import CardHost from './CardHost.vue'
import { CARD_CONTENT_COLS } from '../../lib/grid'
import type { CardSpec } from '../../lib/grid'
import { loadLayout } from '../../services/layout'
import { loadPluginCatalog } from '../../services/plugin-registry'
import { configurePluginRuntime } from '../../services/plugin-runtime'

const props = defineProps<{ instanceId: string }>()

const card = ref<CardSpec | null>(null)
const sizeId = ref('')
const emptyText = ref('正在打开…')

/**
 * 每个 webview 有自己的模块实例：这里必须重新 activate 一次，
 * 不能指望和面板共用（§8.4.2 第 6 条）。代价是插件在这个窗口里从头 mount。
 */
onMounted(async () => {
  try {
    const catalog = await loadPluginCatalog()
    configurePluginRuntime(catalog)

    const layout = await loadLayout()
    const item = layout.items.find((entry) => entry.i === props.instanceId)
    if (!item) {
      emptyText.value = '这张卡片已被删除'
      closeSoon()
      return
    }

    sizeId.value = item.sizeId
    card.value = catalog.cards.find((entry) => entry.key === item.cardKey) ?? null
    if (!card.value) {
      emptyText.value = '这张卡片的插件已不在'
      closeSoon()
    }
  } catch (err) {
    console.error('组件窗口加载失败', err)
    emptyText.value = '加载失败'
  }
})

/** 实例不存在时窗口没有存在意义，留 800ms 让人看清原因再关 */
function closeSoon(): void {
  window.setTimeout(() => {
    void getCurrentWindow().close()
  }, 800)
}
</script>

<style>
/*
 * 根元素背景只能写在这里，不能挂在 html/body/#app 上：
 * 所有窗口共用同一份 bundle，全局选择器会盖掉其他窗口的透明底。
 */
.card-window {
  box-sizing: border-box;
  width: 100vw;
  height: 100vh;
  padding: 12px;
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.card-window-empty {
  margin: 0;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
  color: var(--md-sys-color-on-surface-variant);
}
</style>
