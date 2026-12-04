<template>
  <div class="settings-root">
    <header class="settings-header">
      <button type="button" class="icon-btn" aria-label="返回面板" @click="emit('back')">
        ←
      </button>
      <span class="settings-title" data-tauri-drag-region>设置</span>
    </header>

    <div class="settings-body">
      <nav class="settings-nav">
        <button
          v-for="tab in TABS"
          :key="tab.id"
          type="button"
          class="nav-item"
          :class="{ 'is-active': active === tab.id }"
          :data-testid="`settings-tab-${tab.id}`"
          @click="active = tab.id"
        >
          {{ tab.label }}
        </button>
      </nav>

      <section class="settings-pane" :data-testid="`settings-pane-${active}`">
        <h2 class="pane-title">{{ activeLabel }}</h2>
        <GeneralPane v-if="active === 'general'" :settings="settings" @update="update" />
        <ThemePane v-else-if="active === 'theme'" :settings="settings" @update="update" />
        <PetPane v-else-if="active === 'pet'" :settings="settings" @update="update" />
        <PanelPane v-else-if="active === 'panel'" :settings="settings" @update="update" />
        <PluginsPane v-else-if="active === 'plugins'" :settings="settings" @update="update" />
        <AboutPane v-else-if="active === 'about'" />
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import AboutPane from './AboutPane.vue'
import GeneralPane from './GeneralPane.vue'
import PanelPane from './PanelPane.vue'
import PetPane from './PetPane.vue'
import PluginsPane from './PluginsPane.vue'
import ThemePane from './ThemePane.vue'
import { useSettings } from './useSettings'

type TabId = 'general' | 'theme' | 'pet' | 'panel' | 'plugins' | 'about'

interface Tab {
  id: TabId
  label: string
}

/** 顺序固定：通用 → 主题 → 宠物 → 功能面板 → 插件 → 关于（§8.6） */
const TABS: Tab[] = [
  { id: 'general', label: '通用' },
  { id: 'theme', label: '主题' },
  { id: 'pet', label: '宠物' },
  { id: 'panel', label: '功能面板' },
  { id: 'plugins', label: '插件' },
  { id: 'about', label: '关于' },
]

const props = withDefaults(defineProps<{ initialTab?: TabId }>(), { initialTab: 'general' })
const emit = defineEmits<{ back: [] }>()

const active = ref<TabId>(props.initialTab)
const { settings, update } = useSettings()
const activeLabel = computed(() => TABS.find((tab) => tab.id === active.value)?.label ?? '通用')
</script>

<style scoped>
.settings-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--dp-color-surface, #fbfcff);
  color: var(--dp-color-on-surface, #1a1c1e);
}

.settings-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  -webkit-app-region: drag;
}

.settings-title {
  font-size: 13px;
  font-weight: 600;
}

.icon-btn {
  border: 0;
  border-radius: 8px;
  width: 26px;
  height: 26px;
  cursor: pointer;
  background: var(--dp-color-surface-container-high, #e8eaed);
  color: inherit;
  -webkit-app-region: no-drag;
}

.settings-body {
  flex: 1;
  display: flex;
  gap: 12px;
  padding: 0 12px 12px;
  min-height: 0;
}

.settings-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 104px;
  flex: 0 0 auto;
}

.nav-item {
  border: 0;
  border-radius: 8px;
  padding: 7px 10px;
  text-align: left;
  font-size: 12px;
  cursor: pointer;
  background: transparent;
  color: inherit;
}

.nav-item:hover {
  background: var(--dp-color-surface-container, #f1f3f6);
}

.nav-item.is-active {
  background: var(--dp-color-surface-container-high, #e8eaed);
  font-weight: 600;
}

.settings-pane {
  flex: 1;
  min-width: 0;
  overflow: auto;
  border-radius: 12px;
  padding: 12px 14px;
  background: var(--dp-color-surface-container-low, #f7f8fa);
}

.pane-title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
}

.pane-placeholder {
  margin: 0;
  font-size: 12px;
  opacity: 0.6;
}
</style>
