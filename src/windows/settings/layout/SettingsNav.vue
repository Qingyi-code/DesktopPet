<script lang="ts">
export type TabId = 'general' | 'theme' | 'pet' | 'panel' | 'llm' | 'plugins' | 'about'

/** 顺序固定：通用 → 主题 → 宠物 → 功能面板 → 模型 → 插件 → 关于（§8.6） */
export const TABS: ReadonlyArray<{ id: TabId; label: string; icon: string }> = [
  { id: 'general', label: '通用', icon: 'tune' },
  { id: 'theme', label: '主题', icon: 'palette' },
  { id: 'pet', label: '宠物', icon: 'pets' },
  { id: 'panel', label: '功能面板', icon: 'dashboard' },
  { id: 'llm', label: '模型', icon: 'psychology' },
  { id: 'plugins', label: '插件', icon: 'extension' },
  { id: 'about', label: '关于', icon: 'info' },
]
</script>

<script setup lang="ts">
defineProps<{ active: TabId }>()

const emit = defineEmits<{ (e: 'select', id: TabId): void }>()
</script>

<template>
  <nav class="settings-nav">
    <div
      v-for="tab in TABS"
      :key="tab.id"
      class="nav-item"
      :class="{ 'is-active': active === tab.id }"
    >
      <md-icon-button
        type="button"
        :selected="active === tab.id"
        :aria-label="tab.label"
        :aria-current="active === tab.id ? 'page' : undefined"
        :data-testid="`settings-tab-${tab.id}`"
        @click="emit('select', tab.id)"
      >
        <span class="dp-icon material-symbols-rounded" aria-hidden="true">{{ tab.icon }}</span>
        <span
          slot="selected"
          class="dp-icon dp-icon--filled material-symbols-rounded"
          aria-hidden="true"
          >{{ tab.icon }}</span
        >
      </md-icon-button>
      <span class="nav-label" aria-hidden="true">{{ tab.label }}</span>
    </div>
  </nav>
</template>

<style scoped>
.settings-nav {
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-1, 4px);
  width: 104px;
  flex: 0 0 auto;
}

.nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--dp-space-1, 4px);
  border-radius: 999px;
  padding: var(--dp-space-1, 4px) 0;
  cursor: pointer;
  color: var(--md-sys-color-on-surface-variant, #44474e);
  --md-icon-button-icon-size: 24px;
}

.nav-item:hover {
  background: var(--md-sys-color-surface-container, #f1f3f6);
}

.nav-item.is-active {
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
  --md-icon-button-selected-icon-color: var(--md-sys-color-on-secondary-container, #1d192b);
}

.nav-label {
  font-size: var(--md-sys-typescale-label-medium-size, 0.75rem);
  line-height: var(--md-sys-typescale-label-medium-line-height, 1rem);
}

.nav-item.is-active .nav-label {
  font-weight: 600;
}

.dp-icon {
  font-variation-settings: 'FILL' 0;
}

.dp-icon--filled {
  font-variation-settings: 'FILL' 1;
}
</style>
