<template>
  <div class="pane">
    <div class="row">
      <span class="row-label">卡片透明度</span>
      <input
        type="number"
        min="0.3"
        max="1"
        step="0.1"
        :value="settings.panel.cardOpacity"
        @change="onOpacity"
      />
      <span class="hint">0.3 – 1</span>
    </div>

    <div class="row">
      <span class="row-label">卡片标题</span>
      <label class="choice">
        <input
          type="checkbox"
          :checked="settings.panel.showCardTitle"
          @change="update({ panel: { showCardTitle: !settings.panel.showCardTitle } })"
        />
        显示标题栏
      </label>
    </div>

    <div class="row">
      <span class="row-label">布局</span>
      <button type="button" class="danger" @click="resetLayout">重置布局</button>
      <span class="hint">卡片位置会全部清空，实例数据保留</span>
    </div>

    <p v-if="message" class="message">{{ message }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { emit } from '@tauri-apps/api/event'
import { saveLayout } from '../../services/layout'
import type { Settings, SettingsPatch } from '../../services/settings'

const props = defineProps<{ settings: Settings }>()
const emitUpdate = defineEmits<{ update: [patch: SettingsPatch] }>()

const message = ref('')

function update(patch: SettingsPatch): void {
  emitUpdate('update', patch)
}

function onOpacity(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  const clamped = Math.min(1, Math.max(0.3, Number.isFinite(value) ? value : 1))
  update({ panel: { cardOpacity: clamped } })
}

async function resetLayout(): Promise<void> {
  if (!window.confirm('重置布局？所有卡片位置会清空。')) return
  await saveLayout({ version: 1, items: [], windows: {} })
  // 面板窗口接住后清掉内存中的布局，不用来回切 hash
  await emit('dp://layout-reset')
  message.value = '布局已重置'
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
.choice {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}
.hint {
  font-size: 11px;
  opacity: 0.55;
}
input {
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  padding: 3px 6px;
  font-size: 12px;
  background: var(--dp-color-surface-container-lowest, #fff);
  color: inherit;
  width: 72px;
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
button.danger {
  color: var(--dp-color-error, #b3261e);
}
.message {
  color: #2c7a4b;
}
</style>
