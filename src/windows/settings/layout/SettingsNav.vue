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
  <!-- 自绘 24×24 线性图标雪碧图：stroke 走 currentColor，随选中态变色 -->
  <svg class="nav-sprite" aria-hidden="true">
    <symbol id="icon-tune" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <path d="M4 8h16" /><circle cx="9" cy="8" r="2.6" />
        <path d="M4 16h16" /><circle cx="15" cy="16" r="2.6" />
      </g>
    </symbol>
    <symbol id="icon-palette" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-1.8 0-1.5-1.2-1.7-1.2-3 0-1.3 1-2.2 2.6-2.2H17a4 4 0 0 0 4-4c0-4.4-4-7-9-7Z" />
        <circle cx="8" cy="9" r="1.2" /><circle cx="12" cy="7.4" r="1.2" /><circle cx="16" cy="9" r="1.2" />
      </g>
    </symbol>
    <symbol id="icon-pets" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <ellipse cx="6.6" cy="9" rx="1.9" ry="2.3" /><ellipse cx="10.6" cy="6" rx="1.9" ry="2.3" />
        <ellipse cx="15" cy="7.2" rx="1.9" ry="2.3" /><ellipse cx="18.2" cy="11" rx="1.8" ry="2.2" />
        <path d="M8.6 15.6c0-2 1.5-3.1 3.4-3.1s3.4 1.1 3.4 3.1c0 2.2-1.5 4.4-3.4 4.4s-3.4-2.2-3.4-4.4Z" />
      </g>
    </symbol>
    <symbol id="icon-dashboard" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" stroke-width="1.8">
        <rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" />
        <rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" />
      </g>
    </symbol>
    <symbol id="icon-psychology" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <circle cx="12" cy="12" r="3.2" />
        <circle cx="5.5" cy="5.5" r="1.6" /><circle cx="18.5" cy="5.5" r="1.6" />
        <circle cx="5.5" cy="18.5" r="1.6" /><circle cx="18.5" cy="18.5" r="1.6" />
        <path d="M6.8 6.8l2.6 2.6M17.2 6.8l-2.6 2.6M6.8 17.2l2.6-2.6M17.2 17.2l-2.6-2.6" />
      </g>
    </symbol>
    <symbol id="icon-extension" viewBox="0 0 24 24">
      <path
        fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"
        d="M10 4h4v3a2 2 0 1 0 3 3h3v4h-3a2 2 0 1 0-3 3v3h-4v-3a2 2 0 1 0-3-3H4v-4h3a2 2 0 1 0 3-3V4Z"
      />
    </symbol>
    <symbol id="icon-info" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5.4" /><circle cx="12" cy="7.8" r="0.6" fill="currentColor" />
      </g>
    </symbol>
  </svg>

  <nav class="settings-nav">
    <button
      v-for="tab in TABS"
      :key="tab.id"
      type="button"
      class="nav-item"
      :class="{ 'is-active': active === tab.id }"
      :aria-current="active === tab.id ? 'page' : undefined"
      :data-testid="`settings-tab-${tab.id}`"
      @click="emit('select', tab.id)"
    >
      <svg class="nav-item-icon"><use :href="`#icon-${tab.icon}`" /></svg>
      <span class="nav-item-label">{{ tab.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.nav-sprite {
  display: none;
}

.settings-nav {
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-1, 4px);
  width: 104px;
  flex: 0 0 auto;
}

.nav-item {
  border: 0;
  border-radius: 999px;
  padding: var(--dp-space-1, 4px) var(--dp-space-2, 8px);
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

.nav-item-icon {
  width: 24px;
  height: 24px;
  flex: 0 0 auto;
}

.nav-item-label {
  font-size: var(--md-sys-typescale-label-medium-size, 0.75rem);
  line-height: var(--md-sys-typescale-label-medium-line-height, 1rem);
}

.nav-item.is-active .nav-item-label {
  font-weight: 600;
}
</style>
