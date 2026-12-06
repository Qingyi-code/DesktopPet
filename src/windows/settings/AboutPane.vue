<template>
  <div class="pane">
    <DpSection title="应用信息">
      <DpRow label="版本"><span>{{ version }}</span></DpRow>
      <DpRow label="简介"><span>{{ shortDescription }}</span></DpRow>
      <DpRow label="许可"><span>MIT · {{ copyright }}</span></DpRow>
    </DpSection>
    <DpSection title="维护">
      <DpRow label="日志">
        <md-text-button type="button" @click="openLogs">打开日志目录</md-text-button>
      </DpRow>
      <DpRow label="更新">
        <a href="https://github.com/" target="_blank" rel="noreferrer">前往下载页</a>
        <template #hint>v1 不做应用内自动更新</template>
      </DpRow>
    </DpSection>
    <p v-if="message" class="dp-message error">{{ message }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { getVersion } from '@tauri-apps/api/app'
import { invoke } from '@tauri-apps/api/core'
import DpRow from '../../components/ui/DpRow.vue'
import DpSection from '../../components/ui/DpSection.vue'
import tauriConfig from '../../../src-tauri/tauri.conf.json'

const { shortDescription, copyright } = tauriConfig.bundle
const version = ref('…')
const message = ref('')

void getVersion()
  .then((value) => {
    version.value = value
  })
  .catch(() => {
    version.value = '未知'
  })

async function openLogs(): Promise<void> {
  try {
    await invoke('open_log_dir')
  } catch (err) {
    message.value = `打不开日志目录：${String(err)}`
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
</style>
