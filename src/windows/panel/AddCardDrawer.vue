<template>
  <aside v-if="open" class="drawer">
    <div class="drawer-head">
      <M3TextField
        class="drawer-search"
        :model-value="query"
        type="search"
        placeholder="搜索卡片"
        ariaLabel="搜索卡片"
        @update:model-value="query = $event"
      />
      <md-icon-button class="drawer-close" aria-label="关闭抽屉" @click="$emit('close')">
        ×
      </md-icon-button>
    </div>

    <div class="drawer-body">
      <section v-for="group in groups" :key="group.id" class="drawer-section">
        <button
          type="button"
          class="section-head"
          :aria-expanded="isOpen(group.id)"
          @click="toggle(group.id)"
        >
          <span class="section-arrow" :class="{ 'is-open': isOpen(group.id) }">▸</span>
          <span class="section-name">{{ group.name }}</span>
          <span class="section-count">{{ group.options.length }}</span>
        </button>

        <div v-if="isOpen(group.id)" class="section-body">
          <button
            v-for="option in group.options"
            :key="option.key"
            type="button"
            class="drawer-item"
            @click="add(option)"
          >
            <span class="item-thumb" :style="thumbStyle(option)"></span>
            <span class="item-title">{{ option.title }}</span>
            <span v-if="option.isDefault" class="item-default">默认</span>
            <span class="item-badge">{{ option.sizeText }}</span>
          </button>
        </div>
      </section>

      <p v-if="groups.length === 0" class="drawer-empty">
        {{ query.trim() ? '没有匹配的卡片' : '还没有安装插件' }}
      </p>
    </div>

    <div class="drawer-foot">本次已添加 {{ addedCount }} 个</div>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import M3TextField from '../../components/ui/m3/M3TextField.vue'
import type { CardSpec, SizeSpec } from '../../lib/grid'

/** 抽屉的一项 = 一个组件的一个档位。尺寸在添加时定型，之后不可更改。 */
interface DrawerOption {
  key: string
  cardKey: string
  sizeId: string
  title: string
  /** 一律是 `w×h`，不用档位名 */
  sizeText: string
  size: SizeSpec
  isDefault: boolean
}

/** 一个插件一格，可整组收起 */
interface DrawerGroup {
  id: string
  name: string
  options: DrawerOption[]
}

const props = defineProps<{
  open: boolean
  cards: CardSpec[]
}>()

const emit = defineEmits<{
  close: []
  add: [payload: { cardKey: string; sizeId: string }]
}>()

const query = ref('')
const addedCount = ref(0)
/** 收起的分组 id。默认全展开——默认收起会让组件列表直接消失，用户找不到入口 */
const collapsed = ref<Set<string>>(new Set())

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) addedCount.value = 0
  }
)

/** 默认档位排在本组最前——用户猜不到作者推荐哪一档 */
function orderedSizes(card: CardSpec): SizeSpec[] {
  return [...card.sizes].sort(
    (a, b) => Number(b.id === card.defaultSizeId) - Number(a.id === card.defaultSizeId)
  )
}

const options = computed<DrawerOption[]>(() =>
  props.cards.flatMap((card) =>
    orderedSizes(card).map((size) => ({
      key: `${card.key}::${size.id}`,
      cardKey: card.key,
      sizeId: size.id,
      title: card.title,
      sizeText: `${size.w}×${size.h}`,
      size,
      isDefault: size.id === card.defaultSizeId,
    }))
  )
)

const searching = computed(() => query.value.trim().length > 0)

const groups = computed<DrawerGroup[]>(() => {
  const keyword = query.value.trim()
  const byId = new Map<string, DrawerGroup>()

  props.cards.forEach((card) => {
    if (keyword && !card.title.includes(keyword)) return
    let group = byId.get(card.pluginId)
    if (!group) {
      group = { id: card.pluginId, name: card.pluginName, options: [] }
      byId.set(card.pluginId, group)
    }
    const cardOptions = options.value.filter((option) => option.cardKey === card.key)
    group.options.push(...cardOptions)
  })

  return [...byId.values()]
})

/** 搜索时强制展开：命中结果被折叠着藏起来，等于搜不到 */
function isOpen(groupId: string): boolean {
  return searching.value || !collapsed.value.has(groupId)
}

function toggle(groupId: string): void {
  const next = new Set(collapsed.value)
  if (next.has(groupId)) next.delete(groupId)
  else next.add(groupId)
  collapsed.value = next
}

function thumbStyle(option: DrawerOption): Record<string, string> {
  const unit = 8
  return { width: `${option.size.w * unit}px`, height: `${option.size.h * unit}px` }
}

function add(option: DrawerOption): void {
  emit('add', { cardKey: option.cardKey, sizeId: option.sizeId })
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
  background: var(--md-sys-color-surface-container-highest);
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
}

.drawer-close {
  --md-icon-button-state-layer-height: 28px;
  --md-icon-button-state-layer-width: 28px;
  --md-icon-button-icon-size: 16px;
}

.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 0 12px 12px;
}

.drawer-section + .drawer-section {
  margin-top: 8px;
}

.section-head {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
  border: 0;
  border-radius: var(--dp-shape-radius-sm);
  background: transparent;
  color: var(--md-sys-color-on-surface-variant);
  font-size: var(--md-sys-typescale-label-medium-size, 0.75rem);
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.section-head:hover {
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface);
}

.section-arrow {
  flex: 0 0 auto;
  font-size: var(--md-sys-typescale-label-small-size, 0.6875rem);
  transition: transform 140ms ease;
}

.section-arrow.is-open {
  transform: rotate(90deg);
}

.section-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.section-count {
  flex: 0 0 auto;
  font-weight: 400;
  opacity: 0.7;
}

.section-body {
  padding-top: 4px;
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
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
  text-align: left;
  cursor: pointer;
}

.drawer-item:hover {
  background: var(--md-sys-color-surface-container-high);
}

/* 直角：这个小方格表达的是"占几个格子"，圆角会把它读成一个图标 */
.item-thumb {
  flex: 0 0 auto;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: 0;
}

.item-title {
  flex: 1;
  min-width: 0;
}

.item-default {
  flex: 0 0 auto;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  font-size: var(--md-sys-typescale-label-medium-size, 0.75rem);
}

.item-badge {
  flex: 0 0 auto;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface-variant);
  font-size: var(--md-sys-typescale-label-medium-size, 0.75rem);
}

.drawer-empty {
  margin: 16px 0;
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
  color: var(--md-sys-color-on-surface-variant);
}

.drawer-foot {
  flex: 0 0 auto;
  padding: 10px 12px;
  border-top: 1px solid var(--md-sys-color-outline-variant);
  font-size: var(--md-sys-typescale-label-medium-size, 0.75rem);
  color: var(--md-sys-color-on-surface-variant);
}
</style>
