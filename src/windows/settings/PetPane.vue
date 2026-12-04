<template>
  <div class="pane">
    <div class="row">
      <span class="row-label">缩放</span>
      <input
        type="number"
        min="0.5"
        max="2"
        step="0.1"
        :value="settings.pet.scale"
        data-testid="pet-scale"
        @change="onScale"
      />
      <span class="hint">0.5× – 2×</span>
    </div>

    <div class="row">
      <span class="row-label">置顶</span>
      <label class="choice">
        <input
          type="checkbox"
          :checked="settings.pet.alwaysOnTop"
          @change="update({ pet: { alwaysOnTop: !settings.pet.alwaysOnTop } })"
        />
        始终显示在最前
      </label>
    </div>

    <div class="row">
      <span class="row-label">点击穿透</span>
      <label class="choice">
        <input
          type="checkbox"
          :disabled="!clickThroughSupported"
          :checked="settings.pet.clickThrough"
          @change="update({ pet: { clickThrough: !settings.pet.clickThrough } })"
        />
        实验功能
      </label>
      <span v-if="!clickThroughSupported" class="hint">当前平台不支持</span>
    </div>

    <div class="row">
      <span class="row-label">待机间隔</span>
      <input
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
        type="number"
        min="1000"
        max="60000"
        step="1000"
        :value="settings.pet.idleRotateMs[1]"
        data-testid="idle-max"
        @change="onIdleMax"
      />
      <span class="hint">毫秒</span>
    </div>

    <div class="row">
      <span class="row-label">位置</span>
      <select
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
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { emitTo, listen } from '@tauri-apps/api/event'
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
input,
select {
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  padding: 3px 6px;
  font-size: 12px;
  background: var(--dp-color-surface-container-lowest, #fff);
  color: inherit;
}
input[type='number'] {
  width: 72px;
}
</style>
