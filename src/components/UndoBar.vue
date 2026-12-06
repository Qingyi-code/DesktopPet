<template>
  <div v-if="visible" class="undo-bar">
    <span class="undo-message">{{ message }}</span>
    <md-text-button type="button" class="undo-action" @click="$emit('undo')">撤销</md-text-button>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  visible: boolean
  message: string
}>()

defineEmits<{
  undo: []
}>()
</script>

<style>
.undo-bar {
  position: absolute;
  left: 50%;
  bottom: 16px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 8px 16px;
  border-radius: 999px;
  background: var(--md-sys-color-surface-container-highest);
  box-shadow: 0 8px 24px -8px rgba(16, 22, 30, 0.35);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
  color: var(--md-sys-color-on-surface);
  white-space: nowrap;
}

.undo-action {
  --md-text-button-container-height: 24px;
}
</style>
