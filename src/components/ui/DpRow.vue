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
  gap: var(--dp-space-3, 12px);
  flex-wrap: wrap;
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
}

.dp-row-label {
  flex: 0 0 104px;
  opacity: 0.7;
}

.dp-row-field {
  display: flex;
  align-items: center;
  gap: var(--dp-space-2, 8px);
  flex-wrap: wrap;
  min-width: 0;
}
</style>
