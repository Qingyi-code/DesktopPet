<template>
  <div v-if="sizes.length > 1" class="size-switcher">
    <button
      v-for="size in sizes"
      :key="size.id"
      type="button"
      class="size-btn"
      :class="{ 'is-active': size.id === modelValue }"
      @click.stop="$emit('update:modelValue', size.id)"
    >
      {{ size.label ?? `${size.w}×${size.h}` }}
    </button>
  </div>
</template>

<script setup lang="ts">
import type { SizeSpec } from '../lib/grid'

defineProps<{
  sizes: SizeSpec[]
  modelValue: string
}>()

defineEmits<{
  'update:modelValue': [sizeId: string]
}>()
</script>

<style>
.size-switcher {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 8px;
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: 999px;
  background: var(--dp-color-surface-container-highest);
}

.size-btn {
  flex: 1;
  min-width: 0;
  padding: 3px 6px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--dp-color-on-surface-variant);
  font-size: 11px;
  cursor: pointer;
}

.size-btn.is-active {
  background: var(--dp-color-primary);
  color: var(--dp-color-on-primary);
}
</style>
