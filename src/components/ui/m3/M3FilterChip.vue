<template>
  <md-filter-chip :selected="modelValue" :disabled="disabled" @click="onClick">
    <slot />
  </md-filter-chip>
</template>

<script setup lang="ts">
const props = defineProps<{
  modelValue: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

function onClick(): void {
  emit('update:modelValue', !props.modelValue)
}
</script>
