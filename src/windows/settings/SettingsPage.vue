<template>
  <div class="settings-root">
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
        <GeneralPane v-if="active === 'general'" :settings="settings" @update="update" />
        <ThemePane v-else-if="active === 'theme'" :settings="settings" :apply="update" />
        <PetPane v-else-if="active === 'pet'" :settings="settings" @update="update" />
        <PanelPane v-else-if="active === 'panel'" :settings="settings" :apply="update" />
        <LlmPane v-else-if="active === 'llm'" :settings="settings" :apply="update" />
        <PluginsPane v-else-if="active === 'plugins'" :settings="settings" @update="update" />
        <AboutPane v-else-if="active === 'about'" />
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import AboutPane from './AboutPane.vue'
import GeneralPane from './GeneralPane.vue'
import LlmPane from './LlmPane.vue'
import PanelPane from './PanelPane.vue'
import PetPane from './PetPane.vue'
import PluginsPane from './PluginsPane.vue'
import ThemePane from './ThemePane.vue'
import { useSettings } from './useSettings'

type TabId = 'general' | 'theme' | 'pet' | 'panel' | 'llm' | 'plugins' | 'about'

interface Tab {
  id: TabId
  label: string
}

/** 顺序固定：通用 → 主题 → 宠物 → 功能面板 → 模型 → 插件 → 关于（§8.6） */
const TABS: Tab[] = [
  { id: 'general', label: '通用' },
  { id: 'theme', label: '主题' },
  { id: 'pet', label: '宠物' },
  { id: 'panel', label: '功能面板' },
  { id: 'llm', label: '模型' },
  { id: 'plugins', label: '插件' },
  { id: 'about', label: '关于' },
]

const props = withDefaults(defineProps<{ initialTab?: TabId }>(), { initialTab: 'general' })

const active = ref<TabId>(props.initialTab)
const { settings, update } = useSettings()
</script>

<style scoped>
.settings-root {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--md-sys-color-surface, #fbfcff);
  color: var(--md-sys-color-on-surface, #1a1c1e);
}

.settings-body {
  flex: 1;
  display: flex;
  gap: 12px;
  padding: 0 12px 12px;
  min-height: 0;
}

.settings-nav {
  /* 模型编辑浮层是绝对定位、z-index 2：导航要压在它上面，切页签才能点 */
  position: relative;
  z-index: 3;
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
  font-size: var(--dp-font-sm, 12px);
  cursor: pointer;
  background: transparent;
  color: inherit;
}

.nav-item:hover {
  background: var(--md-sys-color-surface-container, #f1f3f6);
}

.nav-item.is-active {
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
  font-weight: 600;
}

.settings-pane {
  flex: 1;
  min-width: 0;
  overflow: auto;
  border-radius: 12px;
  padding: 12px 14px;
  background: var(--md-sys-color-surface-container-low, #f7f8fa);
}

.pane-placeholder {
  margin: 0;
  font-size: var(--dp-font-sm, 12px);
  opacity: 0.6;
}
</style>
