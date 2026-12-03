<template>
  <div class="pet-root" @pointerdown="onPointerDown" @pointerup="onPointerUp">
    <img class="pet-image" :src="idleUrl" alt="" draggable="false" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import idleUrl from '../assets/pet/idle.svg'
import { invoke } from '@tauri-apps/api/core'
import { currentMonitor, getCurrentWindow, LogicalPosition } from '@tauri-apps/api/window'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { classifyPointerGesture } from '../lib/gesture'
import { PANEL_DEFAULT_SIZE, placePanelBeside } from '../lib/placement'

const down = ref<{ x: number; y: number; pointerId: number } | null>(null)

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
  down.value = { x: e.clientX, y: e.clientY, pointerId: e.pointerId }
}

async function onPointerUp(e: PointerEvent) {
  const start = down.value
  down.value = null
  if (!start) return

  const gesture = classifyPointerGesture(start, {
    x: e.clientX,
    y: e.clientY,
    pointerId: e.pointerId,
  })

  if (gesture === 'drag') {
    await getCurrentWindow().startDragging()
  } else if (gesture === 'click') {
    await openPanel()
  }
}

async function openPanel() {
  const panel = await WebviewWindow.getByLabel('panel')
  if (!panel) return
  if (await panel.isVisible()) {
    await panel.setFocus()
    return
  }

  const petWin = getCurrentWindow()
  const scale = await petWin.scaleFactor()
  const petPos = await petWin.outerPosition()
  const petSize = await petWin.outerSize()
  const monitor = await currentMonitor()

  const pet = {
    x: petPos.x / scale,
    y: petPos.y / scale,
    width: petSize.width / scale,
    height: petSize.height / scale,
  }

  const workArea = monitor
    ? {
        x: monitor.position.x / scale,
        y: monitor.position.y / scale,
        width: monitor.size.width / scale,
        height: monitor.size.height / scale,
      }
    : { x: 0, y: 0, width: 1920, height: 1080 }

  const pos = placePanelBeside(pet, PANEL_DEFAULT_SIZE, workArea)
  await panel.setPosition(new LogicalPosition(pos.x, pos.y))
  await panel.show()
  await panel.setFocus()
}

onBeforeUnmount(() => {
  down.value = null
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
}

.pet-image {
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}
</style>
