<template>
  <md-outlined-select
    :value="modelValue"
    :aria-label="ariaLabel"
    :disabled="disabled"
    :menu-positioning="menuPositioning ?? 'popover'"
    @change="onChange"
  >
    <md-select-option
      v-for="option in options"
      :key="option.value"
      :value="option.value"
    >
      <div slot="headline">{{ option.label }}</div>
    </md-select-option>
  </md-outlined-select>
</template>

<script setup lang="ts">
import { readStringValue } from './events'

defineProps<{
  modelValue: string
  options: ReadonlyArray<{ value: string; label: string }>
  ariaLabel: string
  disabled?: boolean
  menuPositioning?: 'absolute' | 'fixed' | 'popover'
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

function onChange(event: Event): void {
  const next = readStringValue(event.currentTarget)
  emit('update:modelValue', next)
  emit('change', next)
}
</script>
