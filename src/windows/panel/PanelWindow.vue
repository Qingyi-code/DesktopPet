<template>
  <WindowChrome
    :title="editing ? '编辑布局 · 完成' : 'DesktopPet'"
    @close="hide"
  >
    <template #toolbar>
      <md-icon-button aria-label="添加卡片" data-testid="add-card" @click="drawerOpen = true">
        ＋
      </md-icon-button>
      <md-icon-button
        :aria-label="editing ? '完成编辑' : '编辑布局'"
        data-testid="edit-layout"
        @click="toggleEditing"
      >
        {{ editing ? '✓' : '✎' }}
      </md-icon-button>
      <md-icon-button aria-label="设置" data-testid="open-settings" @click="openSettings">
        ⚙
      </md-icon-button>
    </template>

    <div v-if="notice" class="dp-notice">
      <span class="notice-text">{{ notice }}</span>
      <button type="button" class="notice-close" aria-label="关闭提示" @click="notice = ''">
        ×
      </button>
    </div>

    <main class="panel-content" :class="{ 'is-editing': editing, 'is-dragging': dragging }">
      <div class="panel-canvas" ref="canvasEl" @contextmenu.prevent="onCanvasContextMenu">
        <GridLayout
          v-model:layout="layout"
          :col-num="cols"
          :row-height="colW"
          :margin="[GRID_MARGIN, GRID_MARGIN]"
          :responsive="false"
          :is-draggable="editing"
          :is-resizable="false"
          :vertical-compact="true"
          :use-css-transforms="true"
          @layout-updated="onLayoutUpdated"
          @drag-event="onDragEvent"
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
            @click.stop="selectInstance(item.i)"
          >
            <div
              class="card-slot"
              :class="{ 'is-selected': selectedId === item.i, 'is-new': newId === item.i }"
              :data-instance="item.i"
            >
              <div v-if="editing" class="grid-guide"></div>
              <CardFrame :editing="editing">
                <CardHost
                  :card="cardOf(item.i)"
                  :instance-id="item.i"
                  :instance-index="indexOf(item.i)"
                  :size-id="sizeIdOf(item.i)"
                  :cols="item.w"
                  :rows="item.h"
                  :expanded="expandedIds.has(item.i)"
                />
              </CardFrame>
              <template v-if="editing">
                <span class="dp-size-label">{{ item.w }}×{{ item.h }}</span>
                <md-icon-button
                  type="button"
                  class="dp-delete"
                  aria-label="删除卡片"
                  @click.stop="deleteInstance(item.i)"
                >
                  ×
                </md-icon-button>
              </template>
            </div>
          </GridItem>
        </GridLayout>

        <div v-if="items.length === 0" class="empty-state">
          <p class="empty-title">还没有卡片</p>
          <md-filled-button type="button" class="empty-action" @click="drawerOpen = true">
            添加卡片
          </md-filled-button>
        </div>
      </div>
    </main>

    <AddCardDrawer
      :open="drawerOpen"
      :cards="cards"
      @close="drawerOpen = false"
      @add="addCard"
    />

    <UndoBar :visible="undoVisible" message="已删除" @undo="undoDelete" />
  </WindowChrome>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { GridLayout, GridItem } from 'grid-layout-plus'
import AddCardDrawer from './AddCardDrawer.vue'
import CardFrame from './CardFrame.vue'
import CardHost from '../card/CardHost.vue'
import UndoBar from './UndoBar.vue'
import WindowChrome from '../../components/WindowChrome.vue'
import { SETTINGS_CHANGED_EVENT } from '../settings/useSettings'
import {
  DEFAULT_GRID_COLS,
  GRID_MARGIN,
  columnWidth,
  fromRenderItems,
  normalizeCols,
  resolveSize,
  toRenderItems,
} from '../../lib/grid'
import type { CardSpec, RenderItem, StoredItem } from '../../lib/grid'
import { shouldIgnoreKeyTarget } from '../../lib/keyboard'
import {
  applyUndo,
  beginRemove,
  findFirstFit,
  needsReflow,
  reflowItems,
  seedItems,
  toGridRects,
} from '../../lib/layout-ops'
import type { UndoState } from '../../lib/layout-ops'
import { loadLayout, pruneWindows, saveLayout } from '../../services/layout'
import { defaultResolver } from '../../services/app-paths'
import { wallpaperBgValue } from '../../services/wallpaper'
import { loadSettings } from '../../services/settings'
import type { Settings } from '../../services/settings'
import type { CardWindowRect } from '../../services/layout'
import { listen } from '@tauri-apps/api/event'
import { PLUGINS_CHANGED_EVENT } from '../../services/plugin-admin'
import { loadPluginCatalog } from '../../services/plugin-registry'
import { NOTICE_EVENT } from '../../services/plugin-notify'
import { configurePluginRuntime, disposePluginRuntime } from '../../services/plugin-runtime'
import {
  closeAllCardWindows,
  closeCardWindow,
  configureCardWindows,
  subscribeCardWindows,
} from '../../services/card-windows'
import { useGridWidth } from './useGridWidth'

const canvasEl = ref<HTMLElement | null>(null)
const gridWidth = useGridWidth(canvasEl)
const cols = ref(DEFAULT_GRID_COLS)
const colW = computed(() => columnWidth(gridWidth.value, cols.value))

const items = ref<StoredItem[]>([])
/** 组件窗口的几何记忆，只关乎"下次开在哪"，不代表现在开着窗口 */
const windows = ref<Record<string, CardWindowRect>>({})
/** 现在真的开着窗口的实例。**不能**用 windows 的键初始化，那些只是记忆 */
const expandedIds = ref<Set<string>>(new Set())
let unsubscribeWindows: (() => void) | null = null

configureCardWindows({
  keys: () => Object.keys(windows.value),
  get: (instanceId) => windows.value[instanceId],
  set: (instanceId, rect) => {
    windows.value = { ...windows.value, [instanceId]: rect }
    // 布局还没读出来就落盘，会把 items 写成空数组，用户的卡片全没
    if (ready) persist()
  },
  delete: (instanceId) => {
    const next = { ...windows.value }
    delete next[instanceId]
    windows.value = next
    if (ready) persist()
  },
})
const layout = ref<RenderItem[]>([])
const editing = ref(false)
const selectedId = ref<string | null>(null)
const drawerOpen = ref(false)
const notice = ref('')
let unlistenNotice: (() => void) | null = null
let unlistenSettingsChanged: (() => void) | null = null
let unlistenPluginsChanged: (() => void) | null = null
let unlistenLayoutReset: (() => void) | null = null

const newId = ref<string | null>(null)
let newTimer: number | null = null

const pendingUndo = ref<UndoState | null>(null)
const undoVisible = ref(false)
const dragging = ref(false)
let undoTimer: number | null = null

/** 首次布局加载完成前，GridLayout 会 emit 一次空 layout-updated，不能让它覆盖磁盘文件 */
let ready = false

/** 插件注册表的结果：内置插件 + 磁盘扫描到的插件 */
const cards = ref<CardSpec[]>([])
/** layout.json 里存的是 cardKey；插件被删掉后查不到，走 1×1 降级而不是删数据 */
const cardsByKey = computed(() => new Map(cards.value.map((card) => [card.key, card])))

function itemOf(instanceId: string): StoredItem | undefined {
  return items.value.find((entry) => entry.i === instanceId)
}

function cardOf(instanceId: string): CardSpec | null {
  const item = itemOf(instanceId)
  if (!item) return null
  return cardsByKey.value.get(item.cardKey) ?? null
}

function sizeIdOf(instanceId: string): string {
  return itemOf(instanceId)?.sizeId ?? ''
}

/** 同 cardKey 实例的序号，从 0 开始（§8.4.3 的 instanceIndex） */
function indexOf(instanceId: string): number {
  const item = itemOf(instanceId)
  if (!item) return 0
  return items.value
    .filter((entry) => entry.cardKey === item.cardKey)
    .findIndex((entry) => entry.i === instanceId)
}

function persist(): void {
  saveLayout({ version: 1, items: items.value, windows: windows.value }).catch((err) => {
    console.error('保存布局失败', err)
  })
}

function syncLayout(): void {
  layout.value = toRenderItems(items.value, cards.value, cols.value)
}

let reflowing = false

function clearUndo(): void {
  if (undoTimer !== null) {
    window.clearTimeout(undoTimer)
    undoTimer = null
  }
  pendingUndo.value = null
  undoVisible.value = false
}

/** 列数变了就按阅读顺序重装；旧坐标在新网格里没有意义，撤销快照一并作废 */
function reflow(): void {
  const next = reflowItems(items.value, cards.value, cols.value)
  reflowing = true
  items.value = next
  layout.value = toRenderItems(next, cards.value, cols.value)
  clearUndo()
  persist()
  void nextTick(() => {
    reflowing = false
  })
}

function setCols(value: number): void {
  const next = normalizeCols(value)
  if (next === cols.value) return
  cols.value = next
  if (ready && items.value.length > 0) reflow()
}

/** 卡片外观由面板窗口统一写到根元素，CardFrame 只负责读 CSS 变量。
 *  --dp-card-opacity 是**卡片背景**的不透明度（color-mix 掺透明），内容不受影响 */
function applyPanelSettings(settings: Settings): void {
  const raw = Number(settings.panel.cardOpacity)
  const opacity = Number.isFinite(raw) ? Math.min(1, Math.max(0.3, raw)) : 1
  const blurRaw = Number(settings.panel.cardBlur)
  const blur = Number.isFinite(blurRaw) ? Math.min(40, Math.max(0, blurRaw)) : 12
  const radiusRaw = Number(settings.panel.cardRadius)
  const radius = Number.isFinite(radiusRaw) ? Math.min(24, Math.max(0, radiusRaw)) : 14
  const root = document.documentElement
  root.style.setProperty('--dp-card-opacity', String(opacity))
  root.style.setProperty('--dp-card-show-title', settings.panel.showCardTitle ? 'block' : 'none')
  root.style.setProperty('--dp-card-blur', `${Math.round(blur)}px`)
  root.style.setProperty('--dp-card-radius', `${Math.round(radius)}px`)
  // 壁纸图层挂在 WindowChrome 的背景上；跟随主题或文件缺失时移除，回落主题色
  if (settings.panel.background === 'image' && settings.panel.wallpaper) {
    const value = wallpaperBgValue(defaultResolver().wallpaperUrl(settings.panel.wallpaper))
    if (value) root.style.setProperty('--dp-panel-bg-image', value)
    else root.style.removeProperty('--dp-panel-bg-image')
  } else {
    root.style.removeProperty('--dp-panel-bg-image')
  }
  setCols(settings.panel.cols)
}

/** 设置页写盘后广播；这里同步内存布局，不靠刷新页面或切 hash */
function onLayoutReset(): void {
  items.value = []
  windows.value = {}
  expandedIds.value = new Set()
  selectedId.value = null
  exitEditing()
  syncLayout()
  persist()
  void closeAllCardWindows()
}

/**
 * 插件消失（卸载/禁用）后它的组件窗口必须关掉：窗口里还是旧代码，会继续往
 * 已经删掉的数据目录写，把刚清空的数据又建回来。
 */
function closeWindowsOfMissingPlugins(next: { cards: CardSpec[] }): void {
  const alive = new Set(next.cards.map((card) => card.pluginId))
  for (const item of items.value) {
    const card = cardOf(item.i)
    if (card && !alive.has(card.pluginId)) void closeCardWindow(item.i)
  }
}

/** 启动时与设置变更后走同一条路：卡片目录不能留在卸载前的状态 */
async function refreshFromSettings(): Promise<void> {
  try {
    const settings = await loadSettings()
    applyPanelSettings(settings)
    const catalog = await loadPluginCatalog(settings.plugins.disabled)
    closeWindowsOfMissingPlugins(catalog)
    cards.value = catalog.cards
    configurePluginRuntime(catalog)
    // 插件恢复（重新启用/装回）后尺寸才可知：之前按 1×1 占位的布局可能重叠，补一次重排
    if (ready && needsReflow(items.value, cards.value, cols.value)) {
      items.value = reflowItems(items.value, cards.value, cols.value)
      syncLayout()
      persist()
    }
    if (catalog.warnings.length > 0) {
      console.warn('插件扫描告警\n' + catalog.warnings.join('\n'))
    }
  } catch (err) {
    console.error('加载插件目录失败', err)
    cards.value = []
  }
}

onMounted(async () => {
  // 先有卡片目录，才有播种与 w/h 解析的依据；顺序反了首启会播种出一张空布局
  await refreshFromSettings()

  try {
    const result = await loadLayout()
    if (result.missing) {
      // 首启播种：只在 layout.json 不存在时发生。用户把卡片删光后文件还在
      // （items: []），不该被重新塞满。
      items.value = seedItems(cards.value, cols.value)
      persist()
    } else if (result.corrupt) {
      // 先备份再重建，否则下面这次 persist 会把用户的原始文件覆盖掉
      await invoke('backup_layout').catch(() => undefined)
      items.value = seedItems(cards.value, cols.value)
      persist()
      notice.value = '布局文件已损坏，原文件已备份为 layout.json.bad'
    } else {
      items.value = result.items
      windows.value = result.windows
      // 设置丢失回落到 8 列、布局文件手改、上次重排中断都可能让 x 越界：
      // 就地重排一次并落盘，别让卡片落在网格外面看不见
      if (needsReflow(items.value, cards.value, cols.value)) {
        items.value = reflowItems(items.value, cards.value, cols.value)
        persist()
      }
    }
  } catch (err) {
    console.error('读取布局失败', err)
    items.value = []
    notice.value = '读取布局失败，本次改动不会保存'
  } finally {
    // 读失败也要放开 ready，否则之后所有编辑都不落盘且没有任何提示
    syncLayout()
    ready = true
  }
})

function exitEditing(): void {
  editing.value = false
  selectedId.value = null
  dragging.value = false
}

function toggleEditing(): void {
  if (editing.value) exitEditing()
  else editing.value = true
}

function selectInstance(instanceId: string): void {
  if (!editing.value) return
  selectedId.value = instanceId
}

function onLayoutUpdated(): void {
  // 重排自己写了一次 layout；随后这次回写只会把同一份坐标再写一遍盘
  if (!ready || reflowing) return
  items.value = fromRenderItems(layout.value, items.value)
  persist()
}

function moveInstance(instanceId: string, dx: number, dy: number): void {
  const item = itemOf(instanceId)
  const card = item ? cardsByKey.value.get(item.cardKey) : undefined
  if (!item || !card) return
  const size = resolveSize(card, item.sizeId)
  const x = Math.max(0, Math.min(item.x + dx, cols.value - size.w))
  const y = Math.max(0, item.y + dy)
  items.value = items.value.map((entry) => (entry.i === instanceId ? { ...entry, x, y } : entry))
  syncLayout()
  persist()
}

function deleteInstance(instanceId: string): void {
  const { items: next, undo } = beginRemove(items.value, instanceId)
  if (!undo) return

  items.value = next
  // 窗口必须一起关：卡片没了它还开着，就留下一个继续跑定时器、又没有布局条目的孤儿
  void closeCardWindow(instanceId)
  windows.value = pruneWindows(next, windows.value)
  if (selectedId.value === instanceId) selectedId.value = null
  syncLayout()
  persist()

  // 5 秒内再删一张会覆盖掉上一张的撤销机会——撤销只回滚最近一次
  if (undoTimer !== null) window.clearTimeout(undoTimer)
  pendingUndo.value = undo
  undoVisible.value = true
  undoTimer = window.setTimeout(() => {
    undoVisible.value = false
    pendingUndo.value = null
    undoTimer = null
  }, 5000)
}

function undoDelete(): void {
  const undo = pendingUndo.value
  if (!undo) return
  if (undoTimer !== null) {
    window.clearTimeout(undoTimer)
    undoTimer = null
  }
  // 还原整份快照而不是只插回一条：删除触发的 compact 已经把它下面的卡片
  // 上移并存了盘，只插一条会落在别人占着的位置上，撤销看起来像一次重排。
  items.value = applyUndo(undo)
  syncLayout()
  persist()
  pendingUndo.value = null
  undoVisible.value = false
}

/** 尺寸由抽屉里选中的那一项决定，添加之后再无改档入口 */
async function addCard(payload: { cardKey: string; sizeId: string }): Promise<void> {
  const card = cardsByKey.value.get(payload.cardKey)
  if (!card) return

  const size = resolveSize(card, payload.sizeId)
  const pos = findFirstFit(
    toGridRects(items.value, cards.value, cols.value),
    { w: size.w, h: size.h },
    cols.value
  )
  const instanceId = `inst_${crypto.randomUUID().slice(0, 8)}`

  items.value = [
    ...items.value,
    { i: instanceId, cardKey: payload.cardKey, sizeId: size.id, ...pos },
  ]
  syncLayout()
  persist()
  await highlight(instanceId)
}

async function highlight(instanceId: string): Promise<void> {
  newId.value = instanceId
  await nextTick()
  const el = canvasEl.value?.querySelector(`[data-instance="${instanceId}"]`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })

  if (newTimer !== null) window.clearTimeout(newTimer)
  newTimer = window.setTimeout(() => {
    newId.value = null
    newTimer = null
  }, 1200)
}

/** 只在空白处右键才开抽屉——点在卡片上应该留给卡片自己 */
function onCanvasContextMenu(e: MouseEvent): void {
  const target = e.target as HTMLElement | null
  if (target === canvasEl.value || target?.classList.contains('vgl-layout')) {
    drawerOpen.value = true
  }
}

const ARROW_DELTA: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    if (drawerOpen.value) {
      drawerOpen.value = false
      return
    }
    if (editing.value) exitEditing()
    return
  }

  if (!editing.value) return
  // 编辑态下抽屉仍可打开，搜索框里按退格不能把选中的卡片删掉
  if (shouldIgnoreKeyTarget(e.target)) return

  const id = selectedId.value
  if (!id) return

  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    deleteInstance(id)
    return
  }

  // spec §8.3.1 还提到 Shift+方向键改尺寸，但尺寸由 sizeId 决定，
  // 自由改一格会造出档位表里不存在的 w/h，与"没有拉伸手柄"冲突，故不实现。
  const delta = ARROW_DELTA[e.key]
  if (!delta) return
  e.preventDefault()
  moveInstance(id, delta[0], delta[1])
}

function onDragEvent(type: string): void {
  // 拖动期间锁滚动：插件只按指针增量定位，容器一滚卡片就与指针脱钩。
  // 编辑态空闲时允许滚动，用户先滚到目标区域再拖。
  dragging.value = type === 'dragstart'
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  unsubscribeWindows = subscribeCardWindows((instanceId, expanded) => {
    const next = new Set(expandedIds.value)
    if (expanded) next.add(instanceId)
    else next.delete(instanceId)
    expandedIds.value = next
  })

  // 系统通知发不出去时插件服务的降级出口（§8.5 notify）
  void listen<{ message: string }>(NOTICE_EVENT, (event) => {
    notice.value = event.payload.message
  }).then((off) => {
    unlistenNotice = off
  })

  void listen(SETTINGS_CHANGED_EVENT, () => {
    void loadSettings()
      .then(applyPanelSettings)
      .catch((err) => console.warn('[panel] 重新读取设置失败，保留当前卡片外观', err))
  }).then((off) => {
    unlistenSettingsChanged = off
  })

  void listen(PLUGINS_CHANGED_EVENT, () => {
    void refreshFromSettings()
  }).then((off) => {
    unlistenPluginsChanged = off
  })

  void listen('dp://layout-reset', onLayoutReset).then((off) => {
    unlistenLayoutReset = off
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  unsubscribeWindows?.()
  unsubscribeWindows = null
  if (undoTimer !== null) window.clearTimeout(undoTimer)
  if (newTimer !== null) window.clearTimeout(newTimer)
  unlistenNotice?.()
  unlistenNotice = null
  unlistenSettingsChanged?.()
  unlistenSettingsChanged = null
  unlistenPluginsChanged?.()
  unlistenPluginsChanged = null
  unlistenLayoutReset?.()
  unlistenLayoutReset = null
  // 应用真正退出时组件窗口一起销毁（§8.1）
  void closeAllCardWindows()
  // 面板卸载 = 插件全部卸载的时机（§8.4.2 第 6 条），blob URL 在这里回收
  disposePluginRuntime()
})

async function hide(): Promise<void> {
  // 有托盘时隐藏、没托盘时退出（§8.1）。判定在 Rust 侧，前端不猜
  await invoke('close_panel').catch((err) => console.error('关闭面板失败', err))
}

/** 设置住在独立窗口，由 Rust 按需创建/聚焦；面板不参与它的生命周期 */
function openSettings(): void {
  void invoke('open_settings').catch((err) => console.error('打开设置失败', err))
}
</script>

<style>

.dp-notice {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 8px 8px;
  padding: 6px 10px;
  border-radius: var(--dp-shape-radius-sm);
  background: var(--md-sys-color-surface-container-high);
  font-size: var(--md-sys-typescale-label-medium-size, 0.75rem);
  color: var(--md-sys-color-on-surface-variant);
}

.notice-text {
  flex: 1;
  min-width: 0;
}

.notice-close {
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: inherit;
  line-height: 1;
  cursor: pointer;
}

.panel-content {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* 只在拖动手势进行时锁滚动，空闲的编辑态仍可滚动到下方再拖 */
.panel-content.is-editing.is-dragging {
  overflow-y: hidden;
}

.panel-content::-webkit-scrollbar {
  width: 6px;
}

.panel-content::-webkit-scrollbar-thumb {
  background: var(--md-sys-color-outline);
  border-radius: 3px;
}

.panel-content::-webkit-scrollbar-thumb:hover {
  background: var(--md-sys-color-on-surface-variant);
}

.panel-content::-webkit-scrollbar-track {
  background: transparent;
}

/* 不要给画布加 padding：外边距由 grid-layout-plus 的 margin 提供，
   两边各提供一次会让列宽与 rowHeight 差 2px，正方形不成立 */
.panel-canvas {
  min-height: 100%;
}

.panel-canvas .vgl-layout {
  width: 100%;
}

.card-slot {
  position: relative;
  height: 100%;
}

.grid-guide {
  position: absolute;
  inset: 0;
  border: 1px dashed var(--md-sys-color-outline-variant);
  border-radius: var(--dp-shape-radius-md);
  pointer-events: none;
}

.card-slot.is-selected .grid-guide {
  border: 2px solid var(--md-sys-color-primary);
}

.dp-card-title {
  display: block;
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
  color: var(--md-sys-color-on-surface-variant);
}

.dp-size-label {
  position: absolute;
  top: 6px;
  left: 12px;
  font-size: var(--md-sys-typescale-body-small-size, 0.75rem);
  color: var(--md-sys-color-on-surface-variant);
  pointer-events: none;
}

.dp-delete {
  position: absolute;
  top: 6px;
  right: 6px;
  --md-icon-button-icon-color: var(--md-sys-color-error);
  --md-icon-button-state-layer-height: 22px;
  --md-icon-button-state-layer-width: 22px;
  --md-icon-button-icon-size: 14px;
}

.card-slot.is-new {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: -2px;
  border-radius: var(--dp-shape-radius-md);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 80px 0;
  color: var(--md-sys-color-on-surface-variant);
}

.empty-title {
  margin: 0;
  font-size: var(--md-sys-typescale-title-medium-size, 1rem);
}

.empty-action {
  align-self: center;
}
</style>
