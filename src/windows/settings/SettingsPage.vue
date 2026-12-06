<template>
  <div class="settings-root">
    <div class="settings-body">
      <SettingsNav :active="active" :tabs="TABS" @select="active = $event" />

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
import { ref } from 'vue'
import AboutPane from './AboutPane.vue'
import GeneralPane from './GeneralPane.vue'
import LlmPane from './LlmPane.vue'
import PanelPane from './PanelPane.vue'
import PetPane from './PetPane.vue'
import PluginsPane from './PluginsPane.vue'
import SettingsNav from './layout/SettingsNav.vue'
import ThemePane from './ThemePane.vue'
import { useSettings } from './useSettings'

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
  gap: var(--dp-space-3, 12px);
  padding: 0 12px 12px;
  min-height: 0;
}

.settings-pane {
  flex: 1;
  min-width: 0;
  overflow: auto;
  border-radius: 12px;
  padding: var(--dp-space-3, 12px) var(--dp-space-4, 16px);
  background: var(--md-sys-color-surface-container-low, #f7f8fa);
  /* 设置域恢复 M3 默认密度：紧凑覆盖只作用于设置窗口之外。
     field top/bottom space 8px 让 select（MWC 2.5 的 select 无独立
     container-height token，高度由 field 决定）与按钮统一 40px 行高，
     修复风格选择器偏大。text-field 另有 :host 桥接
     （--md-outlined-field-top-space: var(--_top-space)），field 级 token
     对其无效，须显式覆盖 text-field 级 token 才能同高。 */
  --md-filled-button-container-height: 40px;
  --md-outlined-button-container-height: 40px;
  --md-text-button-container-height: 40px;
  --md-outlined-field-top-space: 8px;
  --md-outlined-field-bottom-space: 8px;
  --md-outlined-text-field-top-space: 8px;
  --md-outlined-text-field-bottom-space: 8px;
  --md-filter-chip-container-height: 32px;
  --md-icon-button-state-layer-height: 40px;
  --md-icon-button-state-layer-width: 40px;
  --md-icon-button-icon-size: 24px;
}

.pane-placeholder {
  margin: 0;
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
  opacity: 0.6;
}
</style>
