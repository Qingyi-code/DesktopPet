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
import { listen } from '@tauri-apps/api/event'
import { currentMonitor, getCurrentWindow, PhysicalPosition } from '@tauri-apps/api/window'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { GestureTracker } from '../lib/gesture-tracker'
import { placePanelBeside, resolvePanelSize } from '../lib/placement'
import { PET_PLAY_EVENT, PET_SAY_EVENT } from '../services/pet-service'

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

// 仅为 spike 验证而存在：M7 之前要么接进设置项，要么整段删除。
// 监听器不清理——宠物窗口与进程同生命周期。不要在卡片代码里照抄这个模式。
let clickThrough = false
window.addEventListener('keydown', async (e) => {
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 't') {
    clickThrough = !clickThrough
    await invoke('set_pet_click_through', { enabled: clickThrough })
  }
})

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
