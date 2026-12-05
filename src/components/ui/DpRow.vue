<script setup lang="ts">
defineProps<{ label: string }>()
</script>

<template>
  <div class="dp-row">
    <span class="dp-row-label">{{ label }}</span>
    <div class="dp-row-field"><slot /></div>
    <div v-if="$slots.hint" class="dp-hint"><slot name="hint" /></div>
  </div>
</template>

<style scoped>
.dp-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: var(--dp-font-sm, 12px);
}

.dp-row-label {
  flex: 0 0 76px;
  opacity: 0.7;
}

.dp-row-field {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
</style>
