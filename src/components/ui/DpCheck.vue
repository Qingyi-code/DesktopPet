<script setup lang="ts">
defineProps<{
  checked: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{
  change: [checked: boolean]
}>()
</script>

<template>
  <label class="dp-choice">
    <input
      type="checkbox"
      class="dp-dot-input"
      :checked="checked"
      :disabled="disabled"
      @change="emit('change', ($event.target as HTMLInputElement).checked)"
    />
    <span class="dp-dot" aria-hidden="true" />
    <slot />
  </label>
</template>
