<script setup lang="ts">
import { computed } from 'vue'
import SettingRow from '../layout/SettingRow.vue'
import M3TextField from '../../../components/ui/m3/M3TextField.vue'

const props = withDefaults(
  defineProps<{
    label: string
    comment?: string
    disabled?: boolean
    size?: 'xs' | 'sm' | 'md' | 'lg'
    modelValue?: string | null
    defaultValue?: string
    ariaLabel?: string
    type?: 'text' | 'password' | 'number' | 'search'
    placeholder?: string
  }>(),
  { disabled: false, size: 'md', modelValue: null, defaultValue: '', type: 'text' }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

const value = computed(() => (props.modelValue == null ? props.defaultValue : props.modelValue))
const controlLabel = computed(() => props.ariaLabel ?? props.label)
</script>

<template>
  <SettingRow :label="label" :comment="comment" :size="size">
    <M3TextField
      :model-value="value"
      :type="type"
      :placeholder="placeholder"
      :disabled="disabled"
      :ariaLabel="controlLabel"
      @update:model-value="emit('update:modelValue', $event)"
      @change="emit('change', $event)"
    />
  </SettingRow>
</template>
