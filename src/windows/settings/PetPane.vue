<template>
  <div class="pane">
    <DpSection title="外观">
      <DpRow label="缩放">
        <input
          class="dp-number"
          type="number"
          min="0.5"
          max="2"
          step="0.1"
          :value="settings.pet.scale"
          data-testid="pet-scale"
          @change="onScale"
        />
        <template #hint>0.5× – 2×</template>
      </DpRow>
      <DpRow label="置顶">
        <label class="dp-choice">
          <input
            type="checkbox"
            class="dp-check"
            :checked="settings.pet.alwaysOnTop"
            @change="update({ pet: { alwaysOnTop: !settings.pet.alwaysOnTop } })"
          />
          始终显示在最前
        </label>
      </DpRow>
      <DpRow label="点击穿透">
        <label class="dp-choice">
          <input
            type="checkbox"
            class="dp-check"
            :disabled="!clickThroughSupported"
            :checked="settings.pet.clickThrough"
            @change="update({ pet: { clickThrough: !settings.pet.clickThrough } })"
          />
          实验功能
        </label>
        <template v-if="!clickThroughSupported" #hint>当前平台不支持</template>
      </DpRow>
    </DpSection>
    <DpSection title="行为">
      <DpRow label="待机间隔">
        <input
          class="dp-number"
          type="number"
          min="1000"
          max="60000"
          step="1000"
          :value="settings.pet.idleRotateMs[0]"
          data-testid="idle-min"
          @change="onIdleMin"
        />
        <span>至</span>
        <input
          class="dp-number"
          type="number"
          min="1000"
          max="60000"
          step="1000"
          :value="settings.pet.idleRotateMs[1]"
          data-testid="idle-max"
          @change="onIdleMax"
        />
        <template #hint>毫秒</template>
      </DpRow>
      <DpRow label="位置">
        <select
          class="dp-select"
          :value="settings.pet.positionMode"
          @change="
            update({
              pet: { positionMode: ($event.target as HTMLSelectElement).value as Settings['pet']['positionMode'] },
            })
          "
        >
          <option value="remember">记住</option>
          <option value="default">每次回默认位置</option>
          <option value="per-monitor">每块显示器各自记忆</option>
        </select>
      </DpRow>
    </DpSection>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { emitTo, listen } from '@tauri-apps/api/event'
import DpRow from '../../components/ui/DpRow.vue'
import DpSection from '../../components/ui/DpSection.vue'
import { clampIdleRange, clampScale } from '../../lib/pet-settings'
import {
  CLICK_THROUGH_QUERY_EVENT,
  CLICK_THROUGH_SUPPORT_EVENT,
} from '../../services/pet-service'
import type { Settings, SettingsPatch } from '../../services/settings'

const props = defineProps<{ settings: Settings }>()
const emit = defineEmits<{ update: [patch: SettingsPatch] }>()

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

function onScale(event: Event): void {
  update({ pet: { scale: clampScale(Number((event.target as HTMLInputElement).value)) } })
}

function onIdleMin(event: Event): void {
  update({
    pet: {
      idleRotateMs: clampIdleRange([
        Number((event.target as HTMLInputElement).value),
        props.settings.pet.idleRotateMs[1],
      ]),
    },
  })
}

function onIdleMax(event: Event): void {
  update({
    pet: {
      idleRotateMs: clampIdleRange([
        props.settings.pet.idleRotateMs[0],
        Number((event.target as HTMLInputElement).value),
      ]),
    },
  })
}

defineExpose({ clickThroughSupported })
</script>

<style scoped>
.pane {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>
