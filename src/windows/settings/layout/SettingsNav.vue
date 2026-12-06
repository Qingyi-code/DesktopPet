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
    <component
      :is="active === tab.id ? 'md-filled-tonal-button' : 'md-text-button'"
      v-for="tab in TABS"
      :key="tab.id"
      :aria-current="active === tab.id ? 'page' : undefined"
      :data-testid="`settings-tab-${tab.id}`"
      class="nav-item"
      @click="emit('select', tab.id)"
    >
      <span slot="icon" class="material-symbols-rounded" aria-hidden="true">{{ tab.icon }}</span>
      {{ tab.label }}
    </component>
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
  width: 100%;
  --md-filled-tonal-button-container-height: 36px;
  --md-text-button-container-height: 36px;
  --md-filled-tonal-button-icon-size: 20px;
  --md-text-button-icon-size: 20px;
}
</style>
