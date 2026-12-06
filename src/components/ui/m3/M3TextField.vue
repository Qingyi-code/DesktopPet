<template>
  <md-outlined-text-field
    :value="String(modelValue)"
    :type="type ?? 'text'"
    :aria-label="ariaLabel"
    :placeholder="placeholder"
    :disabled="disabled"
    :min="min"
    :max="max"
    :step="step"
    @input="onInput"
    @change="onChange"
  ></md-outlined-text-field>
</template>

<script setup lang="ts">
import { readStringValue } from './events'

defineProps<{
  modelValue: string | number
  ariaLabel: string
  type?: 'text' | 'password' | 'number' | 'search'
  placeholder?: string
  disabled?: boolean
  min?: number
  max?: number
  step?: number
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

function onInput(event: Event): void {
  emit('update:modelValue', readStringValue(event.currentTarget))
}

function onChange(event: Event): void {
  emit('change', readStringValue(event.currentTarget))
}
</script>
