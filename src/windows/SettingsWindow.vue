<template>
  <WindowChrome title="设置" @close="close">
    <SettingsPage />
  </WindowChrome>
</template>

<script setup lang="ts">
import { getCurrentWindow } from '@tauri-apps/api/window'
import WindowChrome from '../components/WindowChrome.vue'
import SettingsPage from './settings/SettingsPage.vue'

function close(): void {
  void getCurrentWindow().close()
}
</script>
