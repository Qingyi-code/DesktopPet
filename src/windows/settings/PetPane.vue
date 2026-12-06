<template>
  <div class="pane">
    <DpSection title="外观">
      <DpRow label="缩放">
        <M3TextField
          :model-value="settings.pet.scale"
          type="number"
          :min="0.5"
          :max="2"
          :step="0.1"
          ariaLabel="缩放"
          data-testid="pet-scale"
          @change="onScale"
        />
        <template #hint>0.5× – 2×</template>
      </DpRow>
      <DpRow label="置顶">
        <M3Switch
          :model-value="settings.pet.alwaysOnTop"
          ariaLabel="始终显示在最前"
          @update:model-value="update({ pet: { alwaysOnTop: $event } })"
        />
        <span class="switch-label">始终显示在最前</span>
      </DpRow>
      <DpRow label="点击穿透">
        <M3Switch
          :model-value="settings.pet.clickThrough"
          :disabled="!clickThroughSupported"
          ariaLabel="实验功能：点击穿透"
          @update:model-value="update({ pet: { clickThrough: $event } })"
        />
        <span class="switch-label">实验功能</span>
        <template v-if="!clickThroughSupported" #hint>当前平台不支持</template>
      </DpRow>
    </DpSection>
    <DpSection title="行为">
      <DpRow label="待机间隔">
        <M3TextField
          :model-value="settings.pet.idleRotateMs[0]"
          type="number"
          :min="1000"
          :max="60000"
          :step="1000"
          ariaLabel="待机间隔最小值"
          data-testid="idle-min"
          @change="onIdleMin"
        />
        <span>至</span>
        <M3TextField
          :model-value="settings.pet.idleRotateMs[1]"
          type="number"
          :min="1000"
          :max="60000"
          :step="1000"
          ariaLabel="待机间隔最大值"
          data-testid="idle-max"
          @change="onIdleMax"
        />
        <template #hint>毫秒</template>
      </DpRow>
      <DpRow label="位置">
        <M3Select
          :model-value="settings.pet.positionMode"
          :options="POSITION_MODES"
          ariaLabel="位置"
          @update:model-value="
            update({ pet: { positionMode: $event as Settings['pet']['positionMode'] } })
          "
        />
      </DpRow>
    </DpSection>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { emitTo, listen } from '@tauri-apps/api/event'
import DpRow from '../../components/ui/DpRow.vue'
import DpSection from '../../components/ui/DpSection.vue'
import M3Select from '../../components/ui/m3/M3Select.vue'
import M3Switch from '../../components/ui/m3/M3Switch.vue'
import M3TextField from '../../components/ui/m3/M3TextField.vue'
import { clampIdleRange, clampScale } from '../../lib/pet-settings'
import {
  CLICK_THROUGH_QUERY_EVENT,
  CLICK_THROUGH_SUPPORT_EVENT,
} from '../../services/pet-service'
import type { Settings, SettingsPatch } from '../../services/settings'

const props = defineProps<{ settings: Settings }>()
const emit = defineEmits<{ update: [patch: SettingsPatch] }>()

const POSITION_MODES: Array<{ value: Settings['pet']['positionMode']; label: string }> = [
  { value: 'remember', label: '记住' },
  { value: 'default', label: '每次回默认位置' },
  { value: 'per-monitor', label: '每块显示器各自记忆' },
]

// 由宠物窗口实际调用 set_pet_click_through 的结果决定，这里不猜平台
const clickThroughSupported = ref(true)
let offSupport: (() => void) | null = null

onMounted(() => {
  void listen<{ supported: boolean }>(CLICK_THROUGH_SUPPORT_EVENT, (event) => {
    clickThroughSupported.value = event.payload.supported
  })
    .then((off) => {
      offSupport = off
      return emitTo('pet', CLICK_THROUGH_QUERY_EVENT)
    })
    .catch((err) => console.warn('[settings] 查询点击穿透支持失败', err))
})

onBeforeUnmount(() => {
  offSupport?.()
  offSupport = null
})

function update(patch: SettingsPatch): void {
  emit('update', patch)
}

function onScale(value: string): void {
  update({ pet: { scale: clampScale(Number(value)) } })
}

function onIdleMin(value: string): void {
  update({
    pet: {
      idleRotateMs: clampIdleRange([Number(value), props.settings.pet.idleRotateMs[1]]),
    },
  })
}

function onIdleMax(value: string): void {
  update({
    pet: {
      idleRotateMs: clampIdleRange([props.settings.pet.idleRotateMs[0], Number(value)]),
    },
  })
}

defineExpose({ clickThroughSupported })
</script>

<style scoped>
.pane {
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-6, 32px);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
}

.switch-label {
  opacity: 0.7;
}
</style>
