<script setup lang="ts">
import { computed } from 'vue'
import SettingRow from '../layout/SettingRow.vue'
import M3Slider from '../../../components/ui/m3/M3Slider.vue'

const props = withDefaults(
  defineProps<{
    label: string
    comment?: string
    disabled?: boolean
    size?: 'xs' | 'sm' | 'md' | 'lg'
    modelValue: number
    ariaLabel?: string
    min: number
    max: number
    step: number
  }>(),
  { disabled: false, size: 'md' }
)

const emit = defineEmits<{
  'update:modelValue': [value: number]
  change: [value: number]
}>()

const controlLabel = computed(() => props.ariaLabel ?? props.label)
</script>

<template>
  <SettingRow :label="label" :comment="comment" :size="size">
    <M3Slider
      :model-value="modelValue"
      :min="min"
      :max="max"
      :step="step"
      :disabled="disabled"
      :ariaLabel="controlLabel"
      @update:model-value="emit('update:modelValue', $event)"
      @change="emit('change', $event)"
    />
  </SettingRow>
</template>
