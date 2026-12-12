<template>
  <div class="pane">
    <SettingSection title="已安装">
      <template #actions>
        <md-outlined-button type="button" data-testid="install-plugin" @click="install">
          从目录安装…
        </md-outlined-button>
      </template>
      <p v-if="error" class="dp-message error">{{ error }}</p>

      <div v-for="plugin in plugins" :key="plugin.id" class="row" :data-testid="`plugin-${plugin.id}`">
        <div class="info">
          <div class="name">{{ plugin.name }} <span class="version">{{ plugin.version }}</span></div>
          <div class="meta">
            {{ plugin.cardCount }} 个组件 ·
            <span v-if="plugin.error" class="bad">{{ plugin.error.slice(0, 120) }}</span>
            <span v-else-if="plugin.enabled" class="ok">已启用</span>
            <span v-else class="off">已禁用</span>
          </div>
        </div>
        <div class="actions">
          <md-text-button type="button" @click="toggle(plugin)">
            {{ plugin.enabled ? '禁用' : '启用' }}
          </md-text-button>
          <md-text-button type="button" @click="reloadRuntime(plugin)">重新加载</md-text-button>
          <md-text-button type="button" class="danger" @click="remove(plugin)">卸载</md-text-button>
        </div>
      </div>

      <p v-if="plugins.length === 0" class="empty">还没有安装磁盘插件</p>
    </SettingSection>
    <SettingSection title="安全提示">
      <p class="dp-hint">本版本只接受目录；`.petplugin` 压缩包尚未支持。</p>
      <p class="dp-hint">插件可访问你的文件与网络，请只安装来源可靠的插件。</p>
    </SettingSection>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { emit as emitEvent } from '@tauri-apps/api/event'
import SettingSection from './layout/SettingSection.vue'
import {
  installMessage,
  installPlugin,
  listPlugins,
  PLUGINS_CHANGED_EVENT,
  togglePlugin,
  uninstallPlugin,
} from '../../services/plugin-admin'
import type { InstalledPlugin } from '../../services/plugin-admin'
import { resetPluginActivation } from '../../services/plugin-runtime'
import type { ScannedPlugin } from '../../services/plugin-registry'
import type { Settings, SettingsPatch } from '../../services/settings'

const props = defineProps<{ settings: Settings }>()
const emit = defineEmits<{ update: [patch: SettingsPatch] }>()

const plugins = ref<InstalledPlugin[]>([])
const error = ref('')

async function reload(): Promise<void> {
  try {
    const scanned = await invoke<ScannedPlugin[]>('list_plugins')
    plugins.value = listPlugins(scanned, props.settings.plugins.disabled)
  } catch (err) {
    error.value = `读取插件列表失败：${String(err)}`
  }
}

onMounted(reload)

async function toggle(plugin: InstalledPlugin): Promise<void> {
  await emit('update', togglePlugin(props.settings, plugin.id, !plugin.enabled))
  await emitEvent(PLUGINS_CHANGED_EVENT)
  await reload()
}

function reloadRuntime(plugin: InstalledPlugin): void {
  resetPluginActivation(plugin.id)
  error.value = plugin.enabled ? '已清掉激活缓存，下次挂载重新加载' : ''
}

async function remove(plugin: InstalledPlugin): Promise<void> {
  if (!window.confirm(`卸载插件「${plugin.name}」？它的数据会一起删除。`)) return
  try {
    await uninstallPlugin(plugin.id, {
      onRemoved: (id) => emit('update', togglePlugin(props.settings, id, true)),
    })
    resetPluginActivation(plugin.id)
    await emitEvent(PLUGINS_CHANGED_EVENT)
    await reload()
  } catch (err) {
    error.value = `卸载失败：${String(err)}`
  }
}

async function install(): Promise<void> {
  try {
    const outcome = await installPlugin()
    error.value = installMessage(outcome)
    resetPluginActivation(outcome.id)
    await emitEvent(PLUGINS_CHANGED_EVENT)
    await reload()
  } catch (err) {
    if (String(err).includes('已取消')) return
    error.value = `安装失败：${String(err)}`
  }
}
</script>

<style scoped>
.pane {
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-6, 32px);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
}

.row {
  display: flex;
  gap: var(--dp-space-2, 8px);
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-radius: var(--dp-shape-radius-sm, 8px);
  background: var(--md-sys-color-surface-container-lowest, #fff);
}

.info {
  min-width: 0;
}

.name {
  font-weight: 600;
}

.version {
  font-weight: 400;
  opacity: 0.6;
}

.meta {
  margin-top: 2px;
  opacity: 0.7;
}

.bad {
  color: var(--md-sys-color-error, #b3261e);
}

.ok {
  color: var(--md-sys-color-success, #2e6b45);
}

.off {
  opacity: 0.6;
}

.actions {
  display: flex;
  gap: var(--dp-space-1, 4px);
  flex: 0 0 auto;
}

.empty {
  opacity: 0.6;
  margin: 0;
}
</style>
