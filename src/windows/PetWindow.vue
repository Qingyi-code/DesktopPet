<template>
  <div
    class="pet-root"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
  >
    <img class="pet-image" :src="idleUrl" alt="" draggable="false" />
    <div v-if="bubble" class="pet-bubble">{{ bubble }}</div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import idleUrl from '../assets/pet/idle.svg'
import { invoke } from '@tauri-apps/api/core'
import { emitTo, listen } from '@tauri-apps/api/event'
import {
  currentMonitor,
  getCurrentWindow,
  PhysicalPosition,
  PhysicalSize,
} from '@tauri-apps/api/window'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { GestureTracker } from '../lib/gesture-tracker'
import { petWindowSize } from '../lib/pet-settings'
import { placePanelBeside, resolvePanelSize } from '../lib/placement'
import {
  CLICK_THROUGH_QUERY_EVENT,
  CLICK_THROUGH_SUPPORT_EVENT,
  PET_PLAY_EVENT,
  PET_SAY_EVENT,
} from '../services/pet-service'
import { loadSettings } from '../services/settings'
import type { Settings } from '../services/settings'

const tracker = new GestureTracker()

// 插件调用 ctx.services.pet.say() 时渲染的气泡；连发只留最后一条，计时器重排
const bubble = ref('')
let bubbleTimer: number | undefined

// 动画状态机的接线在动画计划里做，这里只把请求收下来，避免事件被丢掉
const pendingState = ref<string | null>(null)

const unlisteners: Array<() => void> = []

listen<{ text: string; ms: number }>(PET_SAY_EVENT, (event) => {
  bubble.value = event.payload.text
  if (bubbleTimer !== undefined) window.clearTimeout(bubbleTimer)
  bubbleTimer = window.setTimeout(() => {
    bubble.value = ''
    bubbleTimer = undefined
  }, event.payload.ms)
})
  .then((off) => unlisteners.push(off))
  .catch((err) => console.error('[pet] 监听 pet-say 失败', err))

listen<{ state: string }>(PET_PLAY_EVENT, (event) => {
  pendingState.value = event.payload.state
  console.info('[pet] 收到状态请求', event.payload.state)
})
  .then((off) => unlisteners.push(off))
  .catch((err) => console.error('[pet] 监听 pet-play 失败', err))

let clickThroughSupported = true

/** 缩放只改窗口尺寸；CSS 变量留给动画状态机读，不再叠一层 transform 造成二次放大 */
async function applySettings(settings: Settings): Promise<void> {
  const side = petWindowSize(settings.pet.scale)
  document.getElementById('app')?.style.setProperty('--dp-pet-scale', String(settings.pet.scale))

  const win = getCurrentWindow()
  await win
    .setSize(new PhysicalSize(side, side))
    .catch((err) => console.warn('[pet] 设置缩放失败', err))
  await win
    .setAlwaysOnTop(settings.pet.alwaysOnTop)
    .catch((err) => console.warn('[pet] 设置置顶失败', err))

  try {
    await invoke('set_pet_click_through', { enabled: settings.pet.clickThrough })
    clickThroughSupported = true
  } catch (err) {
    clickThroughSupported = false
    console.warn('[pet] 当前平台不支持点击穿透', err)
  }
  await emitTo('panel', CLICK_THROUGH_SUPPORT_EVENT, { supported: clickThroughSupported }).catch(
    () => undefined
  )
}

function loadAndApply(): Promise<void> {
  return loadSettings()
    .then(applySettings)
    .catch((err) => console.warn('[pet] 读取设置失败，沿用当前外观', err))
}

void loadAndApply()

void listen('dp://settings-changed', () => {
  void loadAndApply()
})
  .then((off) => unlisteners.push(off))
  .catch((err) => console.error('[pet] 监听设置变化失败', err))

void listen(CLICK_THROUGH_QUERY_EVENT, () =>
  emitTo('panel', CLICK_THROUGH_SUPPORT_EVENT, { supported: clickThroughSupported })
)
  .then((off) => unlisteners.push(off))
  .catch((err) => console.error('[pet] 监听点击穿透查询失败', err))

function onPointerDown(e: PointerEvent) {
  tracker.start({ x: e.clientX, y: e.clientY, pointerId: e.pointerId })
}

async function onPointerMove(e: PointerEvent) {
  const signal = tracker.move({ x: e.clientX, y: e.clientY, pointerId: e.pointerId })
  if (signal === 'drag') {
    // 必须在这一刻调用：macOS 的 performWindowDragWithEvent 与 Windows 的
    // HTCAPTION 都要求鼠标键仍按下，等到 pointerup 再拖是无效的。
    await getCurrentWindow().startDragging()
  }
}

async function onPointerUp(e: PointerEvent) {
  const signal = tracker.end({ x: e.clientX, y: e.clientY, pointerId: e.pointerId })
  if (signal === 'click') {
    await openPanel()
  }
}

function onPointerCancel() {
  tracker.cancel()
}

async function openPanel() {
  const panel = await WebviewWindow.getByLabel('panel')
  if (!panel) return
  if (await panel.isVisible()) {
    await panel.setFocus()
    return
  }

  const petWin = getCurrentWindow()
  const petPos = await petWin.outerPosition()
  const petSize = await petWin.outerSize()
  const panelSize = resolvePanelSize(await panel.outerSize().catch(() => null))
  const monitor = await currentMonitor()

  // 全程物理像素：混合 DPI 双屏下若转成逻辑坐标再让 setPosition 转回去，
  // 用的会是面板窗口自己的 scale，与宠物所在屏不一致，位置会整屏级错位。
  if (monitor) {
    const pos = placePanelBeside(
      { x: petPos.x, y: petPos.y, width: petSize.width, height: petSize.height },
      panelSize,
      {
        x: monitor.position.x,
        y: monitor.position.y,
        width: monitor.size.width,
        height: monitor.size.height,
      }
    )
    await panel.setPosition(new PhysicalPosition(pos.x, pos.y))
  }

  await panel.show()
  await panel.setFocus()
}

onBeforeUnmount(() => {
  tracker.cancel()
  if (bubbleTimer !== undefined) window.clearTimeout(bubbleTimer)
  for (const off of unlisteners) off()
  unlisteners.length = 0
})
</script>

<style>
html,
body,
#app {
  margin: 0;
  background: transparent;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
}

.pet-root {
  width: 100vw;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

.pet-bubble {
  position: absolute;
  top: 2px;
  left: 50%;
  transform: translateX(-50%);
  max-width: 90vw;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background: var(--dp-color-surface-container-high, #2b2b2b);
  color: var(--dp-color-on-surface, #fff);
  pointer-events: none;
}

.pet-image {
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}
</style>
