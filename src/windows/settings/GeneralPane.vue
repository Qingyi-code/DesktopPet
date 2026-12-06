<template>
  <div class="pane">
    <SettingSection title="通用行为">
      <SettingChipRow
        label="关闭面板时"
        :options="closeBehaviorOptions"
        :model-value="settings.general.closePanel"
        @update:model-value="onClosePanel"
      />
      <SettingRow label="界面语言" comment="英文翻译未完成，先置灰">
        <M3Select
          model-value="zh-CN"
          :options="[{ value: 'zh-CN', label: '简体中文' }]"
          ariaLabel="界面语言"
          disabled
        />
      </SettingRow>
    </SettingSection>
  </div>
</template>

<script setup lang="ts">
import SettingRow from './layout/SettingRow.vue'
import SettingSection from './layout/SettingSection.vue'
import SettingChipRow from './components/SettingChipRow.vue'
import M3Select from '../../components/ui/m3/M3Select.vue'
import type { Settings, SettingsPatch } from '../../services/settings'

defineProps<{ settings: Settings }>()
const emit = defineEmits<{ update: [patch: SettingsPatch] }>()

const CLOSE_BEHAVIORS: Array<{ id: Settings['general']['closePanel']; label: string }> = [
  { id: 'hide', label: '隐藏' },
  { id: 'quit', label: '退出应用' },
]
const closeBehaviorOptions = CLOSE_BEHAVIORS.map(({ id, label }) => ({ value: id, label }))

function onClosePanel(value: string | string[]): void {
  if (typeof value !== 'string') return
  update({ general: { closePanel: value as Settings['general']['closePanel'] } })
}

function update(patch: SettingsPatch): void {
  emit('update', patch)
}
</script>

<style scoped>
.pane {
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-6, 32px);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
}
</style>
