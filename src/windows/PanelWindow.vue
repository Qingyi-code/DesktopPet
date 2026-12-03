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
      <div class="panel-canvas"></div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { getCurrentWindow } from '@tauri-apps/api/window'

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
</style>
