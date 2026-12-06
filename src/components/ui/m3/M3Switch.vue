<template>
  <md-switch
    :selected="modelValue"
    :disabled="disabled"
    :aria-label="ariaLabel"
    @change="onChange"
  ></md-switch>
</template>

<script setup lang="ts">
import { readBoolean } from './events'

defineProps<{
  modelValue: boolean
  disabled?: boolean
  /** MWC 的 switch 不会被 label 自动命名，必须显式给 */
  ariaLabel: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  change: [value: boolean]
}>()

function onChange(event: Event): void {
  const next = readBoolean(event.currentTarget, 'selected')
  emit('update:modelValue', next)
  emit('change', next)
}
</script>
