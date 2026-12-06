<template>
  <div class="editor-backdrop" data-testid="llm-editor" @click.self="close">
    <div class="editor-card" role="dialog" aria-modal="true" @click.stop>
      <h3 class="editor-title">{{ model ? '编辑模型' : '添加模型' }}</h3>

      <div class="dp-choices type-row">
        <DpRadio
          name="llm-model-type"
          value="openai"
          :checked="draft.type === 'openai'"
          data-testid="llm-editor-type-openai"
          @change="setType('openai')"
        >
          OpenAI 兼容
        </DpRadio>
        <DpRadio
          name="llm-model-type"
          value="shijiang"
          :checked="draft.type === 'shijiang'"
          data-testid="llm-editor-type-shijiang"
          @change="setType('shijiang')"
        >
          诗酱
        </DpRadio>
      </div>

      <DpRow label="名称">
        <input v-model="draft.name" class="dp-input wide" type="text" data-testid="llm-editor-name" />
      </DpRow>

      <DpRow :label="draft.type === 'shijiang' ? '服务地址' : '接口地址'">
        <input
          v-model="draft.baseUrl"
          class="dp-input wide"
          type="text"
          data-testid="llm-editor-base-url"
        />
        <template #hint>
          {{
            draft.type === 'shijiang'
              ? '到端口为止，后面自动拼 /chat 或 /chat_image'
              : '到 /v1 为止，后面自动拼 /chat/completions'
          }}
        </template>
      </DpRow>

      <template v-if="draft.type === 'openai'">
        <DpRow label="模型名">
          <input
            v-model="draft.model"
            class="dp-input wide"
            type="text"
            data-testid="llm-editor-model"
          />
        </DpRow>
        <DpRow label="温度">
          <input
            v-model.number="draft.temperature"
            class="dp-number"
            type="number"
            min="0"
            max="2"
            step="0.1"
            data-testid="llm-editor-temperature"
          />
          <template #hint>0–2，越大越发散</template>
        </DpRow>
        <DpRow label="最大回复">
          <input
            v-model.number="draft.maxTokens"
            class="dp-number"
            type="number"
            min="1"
            max="32000"
            step="256"
            data-testid="llm-editor-max-tokens"
          />
          <template #hint>token 数</template>
        </DpRow>
      </template>

      <DpRow :label="draft.type === 'shijiang' ? '访问码' : 'API Key'">
        <input
          v-model="keyInput"
          class="dp-input wide"
          type="password"
          :placeholder="keySaved ? '已保存，留空保持不变' : '未设置'"
          data-testid="llm-editor-key"
          @input="clearKey = false"
        />
        <button
          type="button"
          class="dp-btn danger"
          :disabled="!keySaved && !keyInput"
          data-testid="llm-editor-key-clear"
          @click="armClearKey"
        >
          {{ clearKey ? '取消清除' : '清除' }}
        </button>
        <template #hint>存在本机，插件读不到</template>
      </DpRow>

      <p v-if="errorText" class="dp-message error" data-testid="llm-editor-error">
        {{ errorText }}
      </p>

      <div class="editor-actions">
        <button type="button" class="dp-btn" data-testid="llm-editor-cancel" @click="close">
          取消
        </button>
        <button
          type="button"
          class="dp-btn primary"
          :disabled="saving"
          data-testid="llm-editor-save"
          @click="save"
        >
          {{ saving ? '保存中…' : '保存' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import DpRadio from '../../components/ui/DpRadio.vue'
import DpRow from '../../components/ui/DpRow.vue'
import type { LlmModelConfig } from '../../services/llm/models'
import { createDraft, draftOf, draftToModel, validateDraft, withType } from './llm-model'
import type { ModelDraft } from './llm-model'
import type { LlmModelType } from '../../lib/plugin-api'

const props = defineProps<{
  model: LlmModelConfig | null
  keySaved: boolean
  submit: (model: LlmModelConfig, key: string, clearKey: boolean) => Promise<void>
  close: () => void
}>()

const draft = ref<ModelDraft>(
  props.model ? draftOf(props.model) : createDraft('openai', crypto.randomUUID())
)
const keyInput = ref('')
const clearKey = ref(false)
const errorText = ref('')
const saving = ref(false)

function setType(type: LlmModelType): void {
  draft.value = withType(draft.value, type)
  errorText.value = ''
}

function armClearKey(): void {
  if (clearKey.value) {
    clearKey.value = false
    return
  }
  clearKey.value = true
  keyInput.value = ''
}

async function save(): Promise<void> {
  const message = validateDraft(draft.value)
  if (message) {
    errorText.value = message
    return
  }
  errorText.value = ''
  saving.value = true
  try {
    await props.submit(draftToModel(draft.value), keyInput.value, clearKey.value)
    props.close()
  } catch (err) {
    // 保存失败留在原地：用户刚填的内容不该因为一次写盘失败丢掉
    errorText.value = `保存失败：${String(err)}`
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
/* 盖住右侧内容、让左侧导航仍可点：层级由 SettingsPage 的 z-index 配合 */
.editor-backdrop {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 40px 16px 16px;
  background: rgba(20, 24, 31, 0.28);
}

.editor-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(420px, 100%);
  max-height: 100%;
  overflow: auto;
  padding: 16px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container-lowest, #fff);
  color: var(--md-sys-color-on-surface, #10161e);
  box-shadow: var(--dp-shadow-2, 0 8px 24px rgba(16, 22, 30, 0.18));
  font-size: var(--dp-font-sm, 12px);
}

.editor-title {
  margin: 0;
  font-size: var(--dp-font-md, 14px);
  font-weight: 600;
}

.wide {
  width: 220px;
}

.editor-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
