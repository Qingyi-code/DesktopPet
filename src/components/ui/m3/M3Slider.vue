<template>
  <div class="slider-field">
    <md-slider
      :value="dragValue ?? modelValue"
      :min="min"
      :max="max"
      :step="step"
      :disabled="disabled"
      :labeled="labeled"
      :aria-label="ariaLabel"
      @input="onInput"
      @change="onChange"
      @pointerup="onPointerUp"
    ></md-slider>
    <span class="value" aria-hidden="true">{{ shown }}</span>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { readNumberValue } from './events'

const props = defineProps<{
  modelValue: number
  min: number
  max: number
  step: number
  disabled?: boolean
  ariaLabel: string
  labeled?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: number]
  input: [value: number]
  change: [value: number]
}>()

/**
 * input（拖动中）只更新实时显示与内部拖动值；落盘仍由 change（松手）触发。
 * 拖动中绑给 md-slider 的是 dragValue：父组件（change → 乐观更新）的滞后回写
 * 不会在拖动中途改写 thumb，避免"往反方向跳一下再回位"的打架。
 */
const dragValue = ref<number | null>(null)
const shown = ref(props.modelValue)
watch(
  () => props.modelValue,
  (next) => {
    shown.value = next
  }
)

function onInput(event: Event): void {
  const next = readNumberValue(event.currentTarget)
  dragValue.value = next
  shown.value = next
  emit('update:modelValue', next)
  emit('input', next)
}

function onChange(event: Event): void {
  const next = readNumberValue(event.currentTarget)
  shown.value = next
  dragValue.value = null
  emit('update:modelValue', next)
  emit('change', next)
}

/** 兜底：值没变化时原生 change 会被 md-slider 吞掉，松手后解除拖动锁定 */
function onPointerUp(): void {
  setTimeout(() => {
    dragValue.value = null
  }, 0)
}
</script>

<style scoped>
.slider-field {
  display: flex;
  align-items: center;
  gap: var(--dp-space-2, 8px);
  min-width: 0;
}

.value {
  min-width: 2.5em;
  text-align: right;
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}
</style>
