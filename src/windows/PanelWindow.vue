<template>
  <div class="panel-root">
    <header class="panel-header" data-tauri-drag-region>
      <span class="panel-title" data-tauri-drag-region>DesktopPet</span>
      <div class="panel-actions">
        <button class="icon-btn" aria-label="添加卡片" data-testid="add-card">＋</button>
        <button class="icon-btn" aria-label="编辑布局" data-testid="edit-layout">✎</button>
        <button class="icon-btn" aria-label="设置" data-testid="open-settings">⚙</button>
        <button class="icon-btn" aria-label="关闭" @click="hide">×</button>
      </div>
    </header>
    <main class="panel-content">
      <div class="panel-canvas" ref="canvasEl">
        <GridLayout
          v-model:layout="layout"
          :col-num="GRID_COLS"
          :row-height="colW"
          :margin="[GRID_MARGIN, GRID_MARGIN]"
          :responsive="false"
          :is-draggable="false"
          :is-resizable="false"
          :vertical-compact="true"
          :use-css-transforms="true"
        >
          <GridItem
            v-for="item in layout"
            :key="item.i"
            :i="item.i"
            :x="item.x"
            :y="item.y"
            :w="item.w"
            :h="item.h"
            :min-w="1"
            :min-h="1"
          >
            <CardFrame>
              <span class="dp-card-title">{{ titleOf(item.i) }}</span>
            </CardFrame>
          </GridItem>
        </GridLayout>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { GridLayout, GridItem } from 'grid-layout-plus'
import CardFrame from '../components/CardFrame.vue'
import { DEMO_CARDS } from '../lib/demo-cards'
import { GRID_COLS, GRID_MARGIN, columnWidth, toRenderItems } from '../lib/grid'
import type { RenderItem, StoredItem } from '../lib/grid'
import { seedItems } from '../lib/layout-ops'
import { loadLayout, saveLayout } from '../services/layout'
import { useGridWidth } from './panel/useGridWidth'

const canvasEl = ref<HTMLElement | null>(null)
const gridWidth = useGridWidth(canvasEl)
const colW = computed(() => columnWidth(gridWidth.value))

const items = ref<StoredItem[]>([])
const layout = ref<RenderItem[]>([])

const cardsByKey = new Map(DEMO_CARDS.map((card) => [card.key, card]))

function titleOf(instanceId: string): string {
  const item = items.value.find((entry) => entry.i === instanceId)
  if (!item) return ''
  return cardsByKey.get(item.cardKey)?.title ?? item.cardKey
}

onMounted(async () => {
  const file = await loadLayout()
  if (file === null) {
    // 首启播种：只在 layout.json 不存在时发生。用户把卡片删光后文件还在
    // （items: []），不该被重新塞满。
    items.value = seedItems(DEMO_CARDS)
    await saveLayout({ version: 1, items: items.value })
  } else {
    items.value = file.items
  }
  layout.value = toRenderItems(items.value, DEMO_CARDS)
})

function hide() {
  getCurrentWindow().hide()
}
</script>

<style>
html,
body,
#app {
  margin: 0;
  height: 100%;
  overflow: hidden;
}

.panel-root {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--dp-color-surface);
  color: var(--dp-color-on-surface);
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 40px;
  flex: 0 0 40px;
  padding: 0 8px 0 16px;
  user-select: none;
  -webkit-user-select: none;
}

.panel-title {
  font-size: 13px;
  font-weight: 600;
}

.panel-actions {
  display: flex;
  align-items: center;
  gap: 2px;
}

.icon-btn {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: var(--dp-shape-radius-sm);
  background: transparent;
  color: var(--dp-color-on-surface-variant);
  font-size: 15px;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease;
}

.icon-btn:hover {
  background: var(--dp-color-surface-container-high);
  color: var(--dp-color-on-surface);
}

.panel-content {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.panel-content::-webkit-scrollbar {
  width: 6px;
}

.panel-content::-webkit-scrollbar-thumb {
  background: var(--dp-color-outline);
  border-radius: 3px;
}

.panel-content::-webkit-scrollbar-thumb:hover {
  background: var(--dp-color-on-surface-variant);
}

.panel-content::-webkit-scrollbar-track {
  background: transparent;
}

.panel-canvas {
  padding: 8px;
  min-height: 100%;
}

.panel-canvas .vgl-layout {
  width: 100%;
}

.dp-card-title {
  display: block;
  font-size: 12px;
  color: var(--dp-color-on-surface-variant);
}
</style>
