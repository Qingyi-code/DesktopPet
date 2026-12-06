<template>
  <M3Dialog :open="true" @cancel="close">
    <template #headline>{{ model ? '编辑模型' : '添加模型' }}</template>

    <div class="editor-body">
      <div class="dp-choices type-row">
        <M3Radio
          id="llm-type-openai"
          name="llm-model-type"
          value="openai"
          :model-value="draft.type"
          ariaLabel="OpenAI 兼容"
          data-testid="llm-editor-type-openai"
          @update:model-value="setType('openai')"
        >
          OpenAI 兼容
        </M3Radio>
        <M3Radio
          id="llm-type-shijiang"
          name="llm-model-type"
          value="shijiang"
          :model-value="draft.type"
          ariaLabel="诗酱"
          data-testid="llm-editor-type-shijiang"
          @update:model-value="setType('shijiang')"
        >
          诗酱
        </M3Radio>
      </div>

      <DpRow label="名称">
        <M3TextField
          class="wide"
          :model-value="draft.name"
          type="text"
          ariaLabel="名称"
          data-testid="llm-editor-name"
          @change="draft.name = $event"
        />
      </DpRow>

      <DpRow :label="draft.type === 'shijiang' ? '服务地址' : '接口地址'">
        <M3TextField
          class="wide"
          :model-value="draft.baseUrl"
          type="text"
          ariaLabel="接口地址"
          data-testid="llm-editor-base-url"
          @change="draft.baseUrl = $event"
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
          <M3TextField
            class="wide"
            :model-value="draft.model"
            type="text"
            ariaLabel="模型名"
            data-testid="llm-editor-model"
            @change="draft.model = $event"
          />
        </DpRow>
        <DpRow label="温度">
          <M3TextField
            :model-value="draft.temperature"
            type="number"
            :min="0"
            :max="2"
            :step="0.1"
            ariaLabel="温度"
            data-testid="llm-editor-temperature"
            @change="draft.temperature = Number($event)"
          />
          <template #hint>0–2，越大越发散</template>
        </DpRow>
        <DpRow label="最大回复">
          <M3TextField
            :model-value="draft.maxTokens"
            type="number"
            :min="1"
            :max="32000"
            :step="256"
            ariaLabel="最大回复"
            data-testid="llm-editor-max-tokens"
            @change="draft.maxTokens = Number($event)"
          />
          <template #hint>token 数</template>
        </DpRow>
      </template>

      <DpRow :label="draft.type === 'shijiang' ? '访问码' : 'API Key'">
        <M3TextField
          class="wide"
          :model-value="keyInput"
          type="password"
          ariaLabel="API Key"
          :placeholder="keySaved ? '已保存，留空保持不变' : '未设置'"
          data-testid="llm-editor-key"
          @update:model-value="onKeyInput"
        />
        <md-text-button
          type="button"
          :disabled="!keySaved && !keyInput"
          data-testid="llm-editor-key-clear"
          @click="armClearKey"
        >
          {{ clearKey ? '取消清除' : '清除' }}
        </md-text-button>
        <template #hint>存在本机，插件读不到</template>
      </DpRow>

      <p v-if="errorText" class="dp-message error" data-testid="llm-editor-error">
        {{ errorText }}
      </p>
    </div>

    <template #actions>
      <md-text-button data-testid="llm-editor-cancel" @click="close">取消</md-text-button>
      <md-filled-button data-testid="llm-editor-save" :disabled="saving" @click="save">
        {{ saving ? '保存中…' : '保存' }}
      </md-filled-button>
    </template>
  </M3Dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import DpRow from '../../components/ui/DpRow.vue'
import M3Dialog from '../../components/ui/m3/M3Dialog.vue'
import M3Radio from '../../components/ui/m3/M3Radio.vue'
import M3TextField from '../../components/ui/m3/M3TextField.vue'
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

function onKeyInput(value: string): void {
  keyInput.value = value
  clearKey.value = false
}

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
.editor-body {
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-3, 12px);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
  min-width: 360px;
}

.type-row {
  margin-bottom: 4px;
}

.wide {
  width: 220px;
}
</style>
