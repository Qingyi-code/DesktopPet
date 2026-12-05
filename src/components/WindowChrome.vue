<template>
  <div class="window-frame">
    <header class="window-bar" data-tauri-drag-region>
      <span class="window-title" data-tauri-drag-region>{{ title }}</span>
      <div class="window-toolbar"><slot name="toolbar" /></div>
      <button type="button" class="dp-icon-btn window-close" aria-label="关闭" @click="emit('close')">
        ×
      </button>
    </header>
    <main class="window-body"><slot /></main>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
</script>

<style scoped>
.window-frame {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--dp-color-surface);
  color: var(--dp-color-on-surface);
  box-shadow: inset 0 0 0 1px var(--dp-color-outline-variant);
  overflow: hidden;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.window-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  flex: 0 0 40px;
  padding: 0 8px 0 16px;
  user-select: none;
  -webkit-user-select: none;
}

.window-title {
  font-size: 13px;
  font-weight: 600;
}

.window-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}

/*
 * 不设 overflow、不定位：面板里的抽屉与撤销条是 position: absolute，
 * 要以 .window-frame 为参照落在标题栏下方。
 */
.window-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
</style>
