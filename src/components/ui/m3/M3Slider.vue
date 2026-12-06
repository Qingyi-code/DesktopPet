<template>
  <md-slider
    :value="modelValue"
    :min="min"
    :max="max"
    :step="step"
    :disabled="disabled"
    :labeled="labeled"
    :aria-label="ariaLabel"
    @change="onChange"
  ></md-slider>
</template>

<script setup lang="ts">
import { readNumberValue } from './events'

defineProps<{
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
  change: [value: number]
}>()

function onChange(event: Event): void {
  const next = readNumberValue(event.currentTarget)
  emit('update:modelValue', next)
  emit('change', next)
}
</script>
