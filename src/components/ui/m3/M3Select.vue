<template>
  <md-outlined-select
    :class="['m3-select', `m3-select--${size ?? 'md'}`]"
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
  size?: 'sm' | 'md' | 'lg'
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

<style scoped>
.m3-select {
  width: fit-content;
  min-width: 0;
  max-width: 100%;
}

.m3-select--sm {
  --md-outlined-field-top-space: 4px;
  --md-outlined-field-bottom-space: 4px;
  --md-outlined-select-text-field-input-text-size: var(--md-sys-typescale-body-small-size, 0.75rem);
  --md-outlined-select-text-field-label-text-size: var(--md-sys-typescale-label-small-size, 0.6875rem);
  --md-outlined-select-text-field-label-text-populated-size: var(--md-sys-typescale-label-small-size, 0.6875rem);
}

.m3-select--md {
  --md-outlined-field-top-space: 8px;
  --md-outlined-field-bottom-space: 8px;
  --md-outlined-select-text-field-input-text-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
  --md-outlined-select-text-field-label-text-size: var(--md-sys-typescale-label-medium-size, 0.75rem);
  --md-outlined-select-text-field-label-text-populated-size: var(--md-sys-typescale-label-medium-size, 0.75rem);
}

.m3-select--lg {
  --md-outlined-field-top-space: 12px;
  --md-outlined-field-bottom-space: 12px;
  --md-outlined-select-text-field-input-text-size: var(--md-sys-typescale-body-large-size, 1rem);
  --md-outlined-select-text-field-label-text-size: var(--md-sys-typescale-label-large-size, 0.875rem);
  --md-outlined-select-text-field-label-text-populated-size: var(--md-sys-typescale-label-large-size, 0.875rem);
}
</style>
