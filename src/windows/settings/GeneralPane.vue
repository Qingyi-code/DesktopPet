<template>
  <div class="pane">
    <DpSection title="通用行为">
      <DpRow label="关闭面板时">
        <div class="dp-choices">
          <M3Radio
            v-for="behavior in CLOSE_BEHAVIORS"
            :key="behavior.id"
            :id="behavior.id === 'hide' ? 'close-hide' : 'close-quit'"
            name="close-panel"
            :value="behavior.id"
            :model-value="settings.general.closePanel"
            :ariaLabel="behavior.label"
            @update:model-value="update({ general: { closePanel: behavior.id } })"
          >
            {{ behavior.label }}
          </M3Radio>
        </div>
      </DpRow>
      <DpRow label="界面语言">
        <M3Select
          model-value="zh-CN"
          :options="[{ value: 'zh-CN', label: '简体中文' }]"
          ariaLabel="界面语言"
          disabled
        />
        <template #hint>英文翻译未完成，先置灰</template>
      </DpRow>
    </DpSection>
  </div>
</template>

<script setup lang="ts">
import DpRow from '../../components/ui/DpRow.vue'
import DpSection from '../../components/ui/DpSection.vue'
import M3Radio from '../../components/ui/m3/M3Radio.vue'
import M3Select from '../../components/ui/m3/M3Select.vue'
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
  gap: var(--dp-space-6, 32px);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
}
</style>
