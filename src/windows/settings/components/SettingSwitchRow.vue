<script setup lang="ts">
import { computed } from 'vue'
import SettingRow from '../layout/SettingRow.vue'
import M3Switch from '../../../components/ui/m3/M3Switch.vue'

const props = withDefaults(
  defineProps<{
    label: string
    comment?: string
    disabled?: boolean
    size?: 'xs' | 'sm' | 'md' | 'lg'
    modelValue?: boolean | null
    defaultValue?: boolean
    ariaLabel?: string
  }>(),
  { disabled: false, size: 'md', modelValue: null, defaultValue: false }
)

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  change: [value: boolean]
}>()

const selected = computed(() =>
  props.modelValue == null ? props.defaultValue : props.modelValue
)
const controlLabel = computed(() => props.ariaLabel ?? props.label)
</script>

<template>
  <SettingRow :label="label" :comment="comment" :size="size">
    <M3Switch
      :model-value="selected"
      :disabled="disabled"
      :ariaLabel="controlLabel"
      @update:model-value="emit('update:modelValue', $event)"
      @change="emit('change', $event)"
    />
  </SettingRow>
</template>
