<script setup lang="ts">
defineProps<{
  name: string
  value: string
  checked: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{
  change: [value: string]
}>()
</script>

<template>
  <label class="dp-choice">
    <input
      type="radio"
      class="dp-dot-input"
      :name="name"
      :value="value"
      :checked="checked"
      :disabled="disabled"
      @change="emit('change', ($event.target as HTMLInputElement).value)"
    />
    <span class="dp-dot" aria-hidden="true" />
    <slot />
  </label>
</template>
