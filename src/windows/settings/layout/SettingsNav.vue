<script lang="ts">
import type { TabId } from '../SettingsPage.vue'

export type NavTab = {
  id: TabId
  label: string
  icon: string
}
</script>

<script setup lang="ts">
defineProps<{ active: TabId; tabs: ReadonlyArray<NavTab> }>()

const emit = defineEmits<{ (e: 'select', id: TabId): void }>()
</script>

<template>

  <nav class="settings-nav">
    <button
      v-for="tab in tabs"
      :key="tab.id"
      type="button"
      class="nav-item"
      :class="{ 'is-active': active === tab.id }"
      :aria-current="active === tab.id ? 'page' : undefined"
      :data-testid="`settings-tab-${tab.id}`"
      @click="emit('select', tab.id)"
    >
      <md-icon>{{ tab.icon }}</md-icon>
      <span class="nav-item-label">{{ tab.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.settings-nav {
  padding: var(--dp-space-2, 8px);
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-4, 8px);
  width: 160px;
  flex: 0 0 auto;
  /* md-icon 默认字体是 Outlined，显式指到 Rounded 才有 FILL 轴 */
  --md-icon-font: 'Material Symbols Rounded';
}

.nav-item {
  border: 0;
  border-radius: 999px;
  padding: var(--dp-space-3, 12px) var(--dp-space-4, 16px);
  display: flex;
  align-items: center;
  gap: var(--dp-space-2, 8px);
  cursor: pointer;
  background: transparent;
  color: var(--md-sys-color-on-surface-variant, #44474e);
}

.nav-item:hover {
  background: var(--md-sys-color-surface-container, #f1f3f6);
}

.nav-item.is-active {
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
}

.nav-item-label {
  font-size: var(--md-sys-typescale-label-medium-size, 0.75rem);
  line-height: var(--md-sys-typescale-label-medium-line-height, 1rem);
}

.nav-item.is-active .nav-item-label {
  font-weight: 600;
}
</style>
