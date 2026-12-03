<template>
  <div class="dp-card" :class="{ 'is-editing': editing }">
    <div class="dp-card-body">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  editing?: boolean
}>()
</script>

<style>
.dp-card {
  height: 100%;
  width: 100%;
  padding: 10px;
  border-radius: var(--dp-shape-radius-md);
  background: var(--dp-color-surface-container);
  overflow: hidden;
  transition: background 140ms ease;
}

.dp-card:hover {
  background: var(--dp-color-surface-container-high);
}

.dp-card-body {
  height: 100%;
  overflow: hidden;
  position: relative;
}

/* 编辑态：内容层彻底不接事件，消除"点内容还是拖卡片"的歧义 */
.dp-card.is-editing .dp-card-body {
  pointer-events: none;
  opacity: 0.55;
}
</style>
