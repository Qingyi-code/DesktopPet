<template>
  <div class="pane">
    <div class="row">
      <span class="row-label">主题</span>
      <select
        class="select"
        :value="settings.general.themeId"
        data-testid="theme-select"
        @change="onThemeChange"
      >
        <option v-for="theme in THEMES" :key="theme.id" :value="theme.id">{{ theme.name }}</option>
      </select>
    </div>

    <div class="row">
      <span class="row-label">明暗模式</span>
      <div class="choices">
        <label v-for="mode in MODES" :key="mode.id" class="choice">
          <input
            type="radio"
            name="color-mode"
            :value="mode.id"
            :checked="settings.general.colorMode === mode.id"
            @change="update({ general: { colorMode: mode.id } })"
          />
          {{ mode.label }}
        </label>
      </div>
    </div>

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
import type { ColorMode } from '../../services/settings'

const props = defineProps<{ settings: Settings }>()
const emit = defineEmits<{ update: [patch: SettingsPatch] }>()

/** 自定义主题目录扫描还没做，先把内置的列出来 */
const THEMES = [{ id: 'default', name: '默认' }]

const MODES: Array<{ id: ColorMode; label: string }> = [
  { id: 'system', label: '跟随系统' },
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
]

const CLOSE_BEHAVIORS: Array<{ id: Settings['general']['closePanel']; label: string }> = [
  { id: 'hide', label: '隐藏' },
  { id: 'quit', label: '退出应用' },
]

function update(patch: SettingsPatch): void {
  emit('update', patch)
}

function onThemeChange(event: Event): void {
  const themeId = (event.target as HTMLSelectElement).value
  update({ general: { themeId } })
}

// props 只用来判断当前选中态，改值一律走 emit
void props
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
