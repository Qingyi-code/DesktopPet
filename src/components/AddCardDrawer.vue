<template>
  <aside v-if="open" class="drawer">
    <div class="drawer-head">
      <input v-model="query" class="drawer-search" type="search" placeholder="搜索卡片" />
      <button type="button" class="drawer-close" aria-label="关闭抽屉" @click="$emit('close')">
        ×
      </button>
    </div>

    <div class="drawer-body">
      <p class="drawer-group">内置示例</p>
      <button
        v-for="card in filtered"
        :key="card.key"
        type="button"
        class="drawer-item"
        @click="add(card.key)"
      >
        <span class="item-thumb" :style="thumbStyle(card)"></span>
        <span class="item-title">{{ card.title }}</span>
        <span v-if="card.sizes.length > 1" class="item-badge">{{ card.sizes.length }} 档</span>
      </button>
      <p v-if="filtered.length === 0" class="drawer-empty">没有匹配的卡片</p>
    </div>

    <div class="drawer-foot">本次已添加 {{ addedCount }} 个</div>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { resolveSize } from '../lib/grid'
import type { CardSpec } from '../lib/grid'

const props = defineProps<{
  open: boolean
  cards: CardSpec[]
}>()

const emit = defineEmits<{
  close: []
  add: [cardKey: string]
}>()

const query = ref('')
const addedCount = ref(0)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) addedCount.value = 0
  }
)

const filtered = computed(() => {
  const keyword = query.value.trim()
  if (!keyword) return props.cards
  return props.cards.filter((card) => card.title.includes(keyword))
})

function thumbStyle(card: CardSpec): Record<string, string> {
  const size = resolveSize(card, card.defaultSizeId)
  const unit = 8
  return { width: `${size.w * unit}px`, height: `${size.h * unit}px` }
}

function add(cardKey: string): void {
  emit('add', cardKey)
  addedCount.value += 1
}
</script>

<style>
.drawer {
  position: absolute;
  top: 40px;
  right: 0;
  bottom: 0;
  width: 320px;
  display: flex;
  flex-direction: column;
  background: var(--dp-color-surface-container-highest);
  box-shadow: -12px 0 32px -16px rgba(16, 22, 30, 0.4);
  z-index: 10;
}

.drawer-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
}

.drawer-search {
  flex: 1;
  min-width: 0;
  height: 30px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--dp-shape-radius-sm);
  background: var(--dp-color-surface-container-lowest);
  color: var(--dp-color-on-surface);
  font-size: 12px;
  outline: none;
}

.drawer-close {
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: var(--dp-shape-radius-sm);
  background: transparent;
  color: var(--dp-color-on-surface-variant);
  font-size: 16px;
  cursor: pointer;
}

.drawer-close:hover {
  background: var(--dp-color-surface-container-high);
}

.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 0 12px 12px;
}

.drawer-group {
  margin: 8px 0;
  font-size: 11px;
  color: var(--dp-color-on-surface-variant);
}

.drawer-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  margin-bottom: 6px;
  border: 0;
  border-radius: var(--dp-shape-radius-sm);
  background: var(--dp-color-surface-container);
  color: var(--dp-color-on-surface);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.drawer-item:hover {
  background: var(--dp-color-surface-container-high);
}

.item-thumb {
  flex: 0 0 auto;
  border: 1px solid var(--dp-color-outline-variant);
  border-radius: 4px;
}

.item-title {
  flex: 1;
  min-width: 0;
}

.item-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--dp-color-surface-container-highest);
  color: var(--dp-color-on-surface-variant);
  font-size: 10px;
}

.drawer-empty {
  margin: 16px 0;
  font-size: 12px;
  color: var(--dp-color-on-surface-variant);
}

.drawer-foot {
  flex: 0 0 auto;
  padding: 10px 12px;
  border-top: 1px solid var(--dp-color-outline-variant);
  font-size: 11px;
  color: var(--dp-color-on-surface-variant);
}
</style>
