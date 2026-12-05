<template>
  <div class="pane">
    <DpSection title="通用行为">
      <DpRow label="关闭面板时">
        <div class="dp-choices">
          <label v-for="behavior in CLOSE_BEHAVIORS" :key="behavior.id" class="dp-choice">
            <input
              type="radio"
              class="dp-radio"
              name="close-panel"
              :value="behavior.id"
              :checked="settings.general.closePanel === behavior.id"
              @change="update({ general: { closePanel: behavior.id } })"
            />
            {{ behavior.label }}
          </label>
        </div>
      </DpRow>
      <DpRow label="界面语言">
        <select class="dp-select" disabled>
          <option>简体中文</option>
        </select>
        <template #hint>英文翻译未完成，先置灰</template>
      </DpRow>
    </DpSection>
  </div>
</template>

<script setup lang="ts">
import DpRow from '../../components/ui/DpRow.vue'
import DpSection from '../../components/ui/DpSection.vue'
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
  gap: 24px;
}
</style>
