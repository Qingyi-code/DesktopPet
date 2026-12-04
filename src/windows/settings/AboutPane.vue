<template>
  <div class="pane">
    <div class="row">
      <span class="row-label">版本</span>
      <span>{{ version }}</span>
    </div>
    <div class="row">
      <span class="row-label">简介</span>
      <span>{{ shortDescription }}</span>
    </div>
    <div class="row">
      <span class="row-label">许可</span>
      <span>MIT · {{ copyright }}</span>
    </div>
    <div class="row">
      <span class="row-label">日志</span>
      <button type="button" @click="openLogs">打开日志目录</button>
    </div>
    <div class="row">
      <span class="row-label">更新</span>
      <a href="https://github.com/" target="_blank" rel="noreferrer">前往下载页</a>
      <span class="hint">v1 不做应用内自动更新</span>
    </div>
    <p v-if="message" class="message">{{ message }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { getVersion } from '@tauri-apps/api/app'
import { invoke } from '@tauri-apps/api/core'
import tauriConfig from '../../../src-tauri/tauri.conf.json'

const { shortDescription, copyright } = tauriConfig.bundle
const version = ref('…')
const message = ref('')

void getVersion()
  .then((value) => {
    version.value = value
  })
  .catch(() => {
    version.value = '未知'
  })

async function openLogs(): Promise<void> {
  try {
    await invoke('open_log_dir')
  } catch (err) {
    message.value = `打不开日志目录：${String(err)}`
  }
}
</script>

<style scoped>
.pane {
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-size: 12px;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.row-label {
  flex: 0 0 76px;
  opacity: 0.7;
}
.hint {
  font-size: 11px;
  opacity: 0.55;
}
button {
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  padding: 3px 8px;
  font-size: 11px;
  cursor: pointer;
  color: inherit;
  background: var(--dp-color-surface-container, #f1f4f9);
}
.message {
  color: var(--dp-color-error, #b3261e);
}
</style>
