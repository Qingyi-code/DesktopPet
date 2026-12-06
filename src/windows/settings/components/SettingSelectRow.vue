<script setup lang="ts">
import { computed } from 'vue'
import SettingRow from '../layout/SettingRow.vue'
import M3Select from '../../../components/ui/m3/M3Select.vue'

const props = withDefaults(
  defineProps<{
    label: string
    comment?: string
    disabled?: boolean
    size?: 'xs' | 'sm' | 'md' | 'lg'
    modelValue?: string | null
    defaultValue?: string
    ariaLabel?: string
    options: ReadonlyArray<{ value: string; label: string }>
  }>(),
  { disabled: false, size: 'md', modelValue: null, defaultValue: '' }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

const selected = computed(() => (props.modelValue == null ? props.defaultValue : props.modelValue))
const controlLabel = computed(() => props.ariaLabel ?? props.label)
const selectSize = computed(() => (props.size === 'xs' ? 'sm' : props.size))
</script>

<template>
  <SettingRow :label="label" :comment="comment" :size="size">
    <M3Select
      :model-value="selected"
      :options="options"
      :ariaLabel="controlLabel"
      :disabled="disabled"
      :size="selectSize"
      @update:model-value="emit('update:modelValue', $event)"
      @change="emit('change', $event)"
    />
  </SettingRow>
</template>
