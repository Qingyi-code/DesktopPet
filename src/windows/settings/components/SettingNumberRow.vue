<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SettingRow from '../layout/SettingRow.vue'
import M3TextField from '../../../components/ui/m3/M3TextField.vue'
import { parseNumberSetting } from './number-value'

const props = withDefaults(
  defineProps<{
    label: string
    comment?: string
    disabled?: boolean
    size?: 'xs' | 'sm' | 'md' | 'lg'
    modelValue?: number | null
    defaultValue?: number
    ariaLabel?: string
    min?: number
    max?: number
    step?: number
    placeholder?: string
  }>(),
  { disabled: false, size: 'md', modelValue: null }
)

const emit = defineEmits<{
  'update:modelValue': [value: number | null]
  change: [value: number | null]
}>()

const rawInput = ref<string | null>(null)
const value = computed(() => {
  if (rawInput.value != null) return rawInput.value
  if (props.modelValue != null) return String(props.modelValue)
  return props.defaultValue == null ? '' : String(props.defaultValue)
})
const controlLabel = computed(() => props.ariaLabel ?? props.label)

watch(() => props.modelValue, (next) => {
  if (rawInput.value != null && parseNumberSetting(rawInput.value) === next) return
  rawInput.value = null
})

function onInput(raw: string): void {
  rawInput.value = raw
  emit('update:modelValue', parseNumberSetting(raw))
}

function onChange(raw: string): void {
  rawInput.value = raw
  emit('change', parseNumberSetting(raw))
}
</script>

<template>
  <SettingRow :label="label" :comment="comment" :size="size">
    <M3TextField
      :model-value="value"
      type="number"
      :min="min"
      :max="max"
      :step="step"
      :placeholder="placeholder"
      :disabled="disabled"
      :ariaLabel="controlLabel"
      @update:model-value="onInput"
      @change="onChange"
    />
  </SettingRow>
</template>
