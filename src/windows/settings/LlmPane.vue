<template>
  <div class="pane">
    <DpSection title="服务">
      <DpRow label="接口地址">
        <input
          class="dp-input wide"
          type="text"
          :value="settings.llm.baseUrl"
          data-testid="llm-base-url"
          @change="onBaseUrl"
        />
        <template #hint>到 /v1 为止，后面自动拼 /chat/completions</template>
      </DpRow>
      <DpRow label="API Key">
        <input
          v-model="draftKey"
          class="dp-input wide"
          type="password"
          placeholder="sk-…"
          data-testid="llm-key"
        />
        <button
          type="button"
          class="dp-btn"
          :disabled="!draftKey.trim()"
          data-testid="llm-key-save"
          @click="saveKey"
        >
          保存
        </button>
        <button
          type="button"
          class="dp-btn danger"
          :disabled="!keySaved"
          data-testid="llm-key-clear"
          @click="clearKey"
        >
          清除
        </button>
        <template #hint>{{ keySaved ? '已保存' : '未设置' }} · 存在本机，插件读不到</template>
      </DpRow>
      <p v-if="keyMessage" class="dp-message" :class="keyMessage.ok ? 'ok' : 'error'">
        {{ keyMessage.text }}
      </p>
    </DpSection>

    <DpSection title="模型">
      <DpRow label="模型名">
        <input
          class="dp-input wide"
          type="text"
          :value="settings.llm.model"
          data-testid="llm-model"
          @change="onModel"
        />
        <template #hint>插件不传 model 时用这个</template>
      </DpRow>
      <DpRow label="温度">
        <input
          class="dp-number"
          type="number"
          min="0"
          max="2"
          step="0.1"
          :value="settings.llm.temperature"
          data-testid="llm-temperature"
          @change="onTemperature"
        />
        <template #hint>0–2，越大越发散</template>
      </DpRow>
      <DpRow label="最大回复">
        <input
          class="dp-number"
          type="number"
          min="1"
          max="32000"
          step="256"
          :value="settings.llm.maxTokens"
          data-testid="llm-max-tokens"
          @change="onMaxTokens"
        />
        <template #hint>token 数</template>
      </DpRow>
    </DpSection>

    <DpSection title="插件">
      <DpRow label="调用权限">
        <DpCheck
          :checked="settings.llm.allowPlugins"
          data-testid="llm-allow-plugins"
          @change="update({ llm: { allowPlugins: $event } })"
        >
          允许插件调用模型
        </DpCheck>
        <template #hint>关掉后插件立刻拿到 config 错误，不会发出请求</template>
      </DpRow>
    </DpSection>

    <DpSection title="连接">
      <DpRow label="测试">
        <button
          type="button"
          class="dp-btn primary"
          :disabled="!keySaved || testing"
          data-testid="llm-test"
          @click="testConnection"
        >
          {{ testing ? '测试中…' : '测试连接' }}
        </button>
        <template #hint>发一个最轻的请求，确认地址与 Key 可用</template>
      </DpRow>
      <p v-if="testMessage" class="dp-message" :class="testMessage.ok ? 'ok' : 'error'">
        {{ testMessage.text }}
      </p>
    </DpSection>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import DpCheck from '../../components/ui/DpCheck.vue'
import DpRow from '../../components/ui/DpRow.vue'
import DpSection from '../../components/ui/DpSection.vue'
import { createLlmService } from '../../services/llm'
import type { Settings, SettingsPatch } from '../../services/settings'

interface Message {
  ok: boolean
  text: string
}

const props = defineProps<{ settings: Settings }>()
const emit = defineEmits<{ update: [patch: SettingsPatch] }>()

const draftKey = ref('')
const keySaved = ref(false)
const keyMessage = ref<Message | null>(null)
const testMessage = ref<Message | null>(null)
const testing = ref(false)

function update(patch: SettingsPatch): void {
  emit('update', patch)
}

function onBaseUrl(event: Event): void {
  const value = (event.target as HTMLInputElement).value.trim()
  update({ llm: { baseUrl: value } })
}

function onModel(event: Event): void {
  const value = (event.target as HTMLInputElement).value.trim()
  update({ llm: { model: value } })
}

function onTemperature(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  update({ llm: { temperature: Math.min(2, Math.max(0, value)) } })
}

function onMaxTokens(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  update({ llm: { maxTokens: Math.min(32000, Math.max(1, Math.round(value))) } })
}

async function refreshStatus(): Promise<void> {
  try {
    keySaved.value = await invoke<boolean>('llm_key_status')
  } catch {
    // 读不到状态就当没配：至少不会误报"已保存"
    keySaved.value = false
  }
}

onMounted(refreshStatus)

async function saveKey(): Promise<void> {
  const key = draftKey.value.trim()
  if (!key) return
  try {
    await invoke('llm_set_key', { key })
    draftKey.value = ''
    keySaved.value = true
    keyMessage.value = { ok: true, text: '已保存' }
    testMessage.value = null
  } catch (err) {
    keyMessage.value = { ok: false, text: `保存失败：${String(err)}` }
  }
}

async function clearKey(): Promise<void> {
  try {
    await invoke('llm_clear_key')
    keySaved.value = false
    keyMessage.value = { ok: true, text: '已清除' }
    testMessage.value = null
  } catch (err) {
    keyMessage.value = { ok: false, text: `清除失败：${String(err)}` }
  }
}

async function testConnection(): Promise<void> {
  testing.value = true
  testMessage.value = null
  try {
    await createLlmService({ ignorePluginGate: true }).complete({
      messages: [{ role: 'user', content: 'ping' }],
      maxTokens: 16,
    })
    testMessage.value = { ok: true, text: '连接成功' }
  } catch (err) {
    const code = (err as { code?: string }).code ?? 'error'
    testMessage.value = { ok: false, text: `${code}：${(err as Error).message}` }
  } finally {
    testing.value = false
  }
}
</script>

<style scoped>
.pane {
  display: flex;
  flex-direction: column;
  gap: 24px;
  font-size: var(--dp-font-sm, 12px);
}

.wide {
  width: 240px;
}
</style>
