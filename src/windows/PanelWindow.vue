<template>
  <div class="panel-root">
    <header class="panel-titlebar" data-tauri-drag-region>
      <span class="panel-title" data-tauri-drag-region>DesktopPet</span>
      <button class="panel-close" aria-label="关闭" @click="hide">×</button>
    </header>
    <main class="panel-body"></main>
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
  background: #f7f7fa;
  color: #1c1b1f;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.panel-titlebar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 36px;
  padding: 0 8px 0 16px;
  flex: 0 0 36px;
  user-select: none;
  -webkit-user-select: none;
}

.panel-title {
  font-size: 13px;
}

.panel-close {
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font-size: 18px;
  line-height: 1;
  color: inherit;
  cursor: pointer;
}

.panel-close:hover {
  background: rgba(0, 0, 0, 0.08);
}

.panel-body {
  flex: 1;
  overflow: auto;
}
</style>
