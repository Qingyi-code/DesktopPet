<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <section class="dp-section">
    <div class="dp-section-head">
      <h3 class="dp-section-title">{{ title }}</h3>
      <div v-if="$slots.actions" class="dp-section-actions"><slot name="actions" /></div>
    </div>
    <div class="dp-section-body"><slot /></div>
  </section>
</template>

<style scoped>
.dp-section {
  /* border: 1px solid green; */
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-4, 16px);
  background: var(--md-sys-color-surface-container, #f7f8fa);
  border-radius: var(--dp-shape-radius-lg, 20px);
  padding: var(--dp-space-4, 16px);
}

.dp-section-head {
  display: flex;
  align-items: center;
  gap: var(--dp-space-2, 8px);
}

.dp-section-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
}

.dp-section-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: var(--dp-space-2, 8px);
}

.dp-section-body {
  margin-left: var(--dp-space-3);
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-3, 12px);
}
</style>
