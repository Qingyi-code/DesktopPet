<template>
  <div v-if="visible" class="undo-bar">
    <span class="undo-message">{{ message }}</span>
    <button type="button" class="undo-action" @click="$emit('undo')">撤销</button>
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
  font-size: 12px;
  color: var(--md-sys-color-on-surface);
  white-space: nowrap;
}

.undo-action {
  border: 0;
  background: transparent;
  color: var(--md-sys-color-primary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
</style>
