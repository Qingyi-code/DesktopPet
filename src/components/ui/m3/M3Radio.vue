<template>
  <span class="m3-radio">
    <md-radio
      :id="id"
      :name="name"
      :value="value"
      :checked="modelValue === value"
      :disabled="disabled"
      :aria-label="ariaLabel"
      @change="onChange"
    ></md-radio>
    <label :for="id"><slot /></label>
  </span>
</template>

<script setup lang="ts">
import { readBoolean } from './events'

const props = defineProps<{
  modelValue: string
  value: string
  name: string
  /** radio 必须用 id + label[for]，不能包进 label */
  id: string
  disabled?: boolean
  /** MWC 的 radio 不会被 label 自动命名，必须显式给 */
  ariaLabel: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

function onChange(event: Event): void {
  if (!readBoolean(event.currentTarget, 'checked')) return
  emit('update:modelValue', props.value)
  emit('change', props.value)
}
</script>

<style scoped>
.m3-radio {
  display: inline-flex;
  align-items: center;
  gap: var(--dp-space-2, 8px);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
}
</style>
