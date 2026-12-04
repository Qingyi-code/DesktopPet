<template>
  <div class="pane">
    <div class="row">
      <span class="row-label">关闭面板时</span>
      <div class="choices">
        <label v-for="behavior in CLOSE_BEHAVIORS" :key="behavior.id" class="choice">
          <input
            type="radio"
            name="close-panel"
            :value="behavior.id"
            :checked="settings.general.closePanel === behavior.id"
            @change="update({ general: { closePanel: behavior.id } })"
          />
          {{ behavior.label }}
        </label>
      </div>
    </div>

    <div class="row">
      <span class="row-label">界面语言</span>
      <div class="choices">
        <select class="select" disabled>
          <option>简体中文</option>
        </select>
        <span class="hint">英文翻译未完成，先置灰</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Settings, SettingsPatch } from '../../services/settings'

defineProps<{ settings: Settings }>()
const emit = defineEmits<{ update: [patch: SettingsPatch] }>()

const CLOSE_BEHAVIORS: Array<{ id: Settings['general']['closePanel']; label: string }> = [
  { id: 'hide', label: '隐藏' },
  { id: 'quit', label: '退出应用' },
]

function update(patch: SettingsPatch): void {
  emit('update', patch)
}
</script>

<style scoped>
.pane {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  font-size: 12px;
}

.row-label {
  flex: 0 0 76px;
  padding-top: 3px;
  opacity: 0.7;
}

.choices {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.choice {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.select {
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  padding: 4px 8px;
  font-size: 12px;
  background: var(--dp-color-surface-container-lowest, #fff);
  color: inherit;
}

.hint {
  font-size: 11px;
  opacity: 0.55;
}
</style>
