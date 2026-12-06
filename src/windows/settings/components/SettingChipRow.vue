<script setup lang="ts">
import { computed } from 'vue'
import SettingRow from '../layout/SettingRow.vue'
import M3FilterChip from '../../../components/ui/m3/M3FilterChip.vue'

const props = withDefaults(
  defineProps<{
    label: string
    comment?: string
    disabled?: boolean
    size?: 'xs' | 'sm' | 'md' | 'lg'
    modelValue?: string | string[] | null
    defaultValue?: string | string[]
    ariaLabel?: string
    multiple?: boolean
    options: ReadonlyArray<{ value: string; label: string }>
  }>(),
  { disabled: false, size: 'md', modelValue: null, multiple: false }
)

const emit = defineEmits<{
  'update:modelValue': [value: string | string[]]
  change: [value: string | string[]]
}>()

const current = computed<string | string[]>(() => {
  if (props.modelValue != null) return props.modelValue
  return props.defaultValue ?? (props.multiple ? [] : '')
})

function isSelected(value: string): boolean {
  if (props.multiple) return Array.isArray(current.value) && current.value.includes(value)
  return !Array.isArray(current.value) && current.value === value
}

function onChipUpdate(option: { value: string; label: string }, next: boolean): void {
  if (!props.multiple) {
    if (next) {
      emit('update:modelValue', option.value)
      emit('change', option.value)
    }
    return
  }

  const values = Array.isArray(current.value) ? current.value : []
  const updated = next
    ? [...values, option.value]
    : values.filter((value) => value !== option.value)
  emit('update:modelValue', updated)
  emit('change', updated)
}
</script>

<template>
  <SettingRow :label="label" :comment="comment" :size="size">
    <div class="dp-choices">
      <M3FilterChip
        v-for="option in options"
        :key="option.value"
        :model-value="isSelected(option.value)"
        :disabled="disabled"
        :aria-label="`${ariaLabel ?? label}：${option.label}`"
        @update:model-value="onChipUpdate(option, $event)"
      >
        {{ option.label }}
      </M3FilterChip>
    </div>
  </SettingRow>
</template>
