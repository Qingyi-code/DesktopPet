<template>
  <div class="pane">
    <DpSection title="外观">
      <DpRow label="卡片透明度">
        <input
          class="dp-number"
          type="number"
          min="0.3"
          max="1"
          step="0.1"
          :value="settings.panel.cardOpacity"
          @change="onOpacity"
        />
        <template #hint>0.3 – 1</template>
      </DpRow>
      <DpRow label="列数">
        <input
          class="dp-number"
          type="number"
          min="4"
          max="12"
          step="1"
          :value="settings.panel.cols"
          @change="onCols"
        />
        <template #hint>4 – 12</template>
      </DpRow>
      <DpRow label="卡片标题">
        <label class="dp-choice">
          <input
            type="checkbox"
            class="dp-check"
            :checked="settings.panel.showCardTitle"
            @change="update({ panel: { showCardTitle: !settings.panel.showCardTitle } })"
          />
          显示标题栏
        </label>
      </DpRow>
    </DpSection>
    <DpSection title="布局">
      <button type="button" class="dp-btn danger" @click="resetLayout">重置布局</button>
      <span class="dp-hint">卡片位置会全部清空，实例数据保留</span>
    </DpSection>
    <p v-if="message" class="dp-message ok">{{ message }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { emit } from '@tauri-apps/api/event'
import DpSection from '../../components/ui/DpSection.vue'
import DpRow from '../../components/ui/DpRow.vue'
import { normalizeCols } from '../../lib/grid'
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

/** 空输入不算 0：还原成当前值，不要夹到 4 */
function onCols(event: Event): void {
  const input = event.target as HTMLInputElement
  const raw = input.value.trim()
  const next = raw === '' ? props.settings.panel.cols : normalizeCols(Number(raw))
  input.value = String(next)
  update({ panel: { cols: next } })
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
  gap: 24px;
}
</style>
