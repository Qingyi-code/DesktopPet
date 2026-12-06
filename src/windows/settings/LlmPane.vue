<template>
  <div class="pane">
    <DpSection title="模型">
      <div class="model-list">
        <div
          v-for="model in settings.llm.models"
          :key="model.id"
          class="model-row"
          :class="{ 'is-active': model.id === settings.llm.activeId }"
          :data-testid="`llm-model-${model.id}`"
          @click="setActive(model.id)"
        >
          <span class="model-name">{{ model.name }}</span>
          <span class="tag">{{ model.type === 'shijiang' ? '诗酱' : 'OpenAI' }}</span>
          <span v-if="model.id === settings.llm.activeId" class="tag is-active">使用中</span>
          <span v-if="keyStatus[model.id] === false" class="tag is-warn">未设置密钥</span>
          <span class="row-actions">
            <button
              type="button"
              class="dp-btn sm"
              :data-testid="`llm-model-edit-${model.id}`"
              @click.stop="openEditor(model)"
            >
              编辑
            </button>
            <button
              type="button"
              class="dp-btn sm danger"
              :data-testid="`llm-model-delete-${model.id}`"
              @click.stop="remove(model.id)"
            >
              {{ armedDelete === model.id ? '确认删除' : '删除' }}
            </button>
          </span>
        </div>

        <button type="button" class="model-add" data-testid="llm-model-add" @click="openEditor(null)">
          ＋ 添加模型
        </button>
      </div>

      <p v-if="actionMessage" class="dp-message" :class="actionMessage.ok ? 'ok' : 'error'">
        {{ actionMessage.text }}
      </p>
      <p v-else-if="settings.llm.models.length === 0" class="dp-hint">
        还没有模型，插件调用会拿到 config 错误。
      </p>
    </DpSection>

    <DpSection title="插件">
      <DpRow label="调用权限">
        <DpCheck
          :checked="settings.llm.allowPlugins"
          data-testid="llm-allow-plugins"
          @change="setAllowPlugins"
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
          :disabled="!canTest || testing"
          data-testid="llm-test"
          @click="testConnection"
        >
          {{ testing ? '测试中…' : '测试连接' }}
        </button>
        <template #hint>对使用中的模型发一个最轻的请求</template>
      </DpRow>
      <p v-if="testMessage" class="dp-message" :class="testMessage.ok ? 'ok' : 'error'">
        {{ testMessage.text }}
      </p>
    </DpSection>

    <Teleport to=".settings-root">
      <LlmModelEditor
        v-if="editor"
        :model="editor.model"
        :key-saved="editor.keySaved"
        :submit="submitModel"
        :close="closeEditor"
      />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import DpCheck from '../../components/ui/DpCheck.vue'
import DpRow from '../../components/ui/DpRow.vue'
import DpSection from '../../components/ui/DpSection.vue'
import type { LlmModelConfig } from '../../services/llm/models'
import type { Settings, SettingsPatch } from '../../services/settings'
import LlmModelEditor from './LlmModelEditor.vue'
import { nextActiveId, removeModel, shouldClearKey, upsertModel } from './llm-model'

interface Message {
  ok: boolean
  text: string
}

interface EditorState {
  model: LlmModelConfig | null
  keySaved: boolean
}

const props = defineProps<{
  settings: Settings
  apply: (patch: SettingsPatch) => Promise<void>
}>()

const editor = ref<EditorState | null>(null)
const keyStatus = ref<Record<string, boolean>>({})
const armedDelete = ref<string | null>(null)
const testing = ref(false)
const testMessage = ref<Message | null>(null)
const actionMessage = ref<Message | null>(null)

const activeModel = computed(
  () => props.settings.llm.models.find((model) => model.id === props.settings.llm.activeId) ?? null
)
const canTest = computed(
  () => activeModel.value !== null && keyStatus.value[activeModel.value.id] === true
)

async function refreshKeyStatus(models: LlmModelConfig[]): Promise<void> {
  const next: Record<string, boolean> = {}
  for (const model of models) {
    try {
      next[model.id] = await invoke<boolean>('llm_key_status', { modelId: model.id })
    } catch {
      // 读不到状态就当没配：至少不会误报「已保存」
      next[model.id] = false
    }
  }
  keyStatus.value = next
}

onMounted(() => refreshKeyStatus(props.settings.llm.models))
watch(
  () => props.settings.llm.models.map((model) => model.id).join(','),
  () => refreshKeyStatus(props.settings.llm.models)
)

function openEditor(model: LlmModelConfig | null): void {
  editor.value = { model, keySaved: model ? keyStatus.value[model.id] === true : false }
  armedDelete.value = null
  testMessage.value = null
}

function closeEditor(): void {
  editor.value = null
}

async function submitModel(
  model: LlmModelConfig,
  key: string,
  clearKey: boolean
): Promise<void> {
  const models = upsertModel(props.settings.llm.models, model)
  const activeId = nextActiveId(models, props.settings.llm.activeId)
  const previous = props.settings.llm.models.find((item) => item.id === model.id) ?? null
  await props.apply({ llm: { models, activeId } })
  // 换了类型就不该沿用旧密钥：OpenAI 的 Key 不能当诗酱的访问码发出去
  if (shouldClearKey(previous, model, clearKey)) {
    await invoke('llm_clear_key', { modelId: model.id })
  } else if (key.trim()) {
    await invoke('llm_set_key', { modelId: model.id, key: key.trim() })
  }
  await refreshKeyStatus(models)
  actionMessage.value = { ok: true, text: `已保存「${model.name}」` }
  testMessage.value = null
}

async function setActive(id: string): Promise<void> {
  if (id === props.settings.llm.activeId) return
  try {
    await props.apply({ llm: { activeId: id } })
    actionMessage.value = null
    testMessage.value = null
  } catch (err) {
    actionMessage.value = { ok: false, text: `切换失败：${String(err)}` }
  }
}

/** 第一次点只是上膛，第二次才真删：模型配错了重填成本不低 */
async function remove(id: string): Promise<void> {
  if (armedDelete.value !== id) {
    armedDelete.value = id
    return
  }
  armedDelete.value = null
  const models = removeModel(props.settings.llm.models, id)
  const activeId = nextActiveId(
    models,
    props.settings.llm.activeId === id ? null : props.settings.llm.activeId
  )
  try {
    await props.apply({ llm: { models, activeId } })
    await invoke('llm_clear_key', { modelId: id }).catch(() => {})
    await refreshKeyStatus(models)
    actionMessage.value = { ok: true, text: '已删除' }
    testMessage.value = null
  } catch (err) {
    // 写盘失败：模型还在，得让用户看见原因
    actionMessage.value = { ok: false, text: `删除失败：${String(err)}` }
  }
}

async function setAllowPlugins(checked: boolean): Promise<void> {
  try {
    await props.apply({ llm: { allowPlugins: checked } })
    actionMessage.value = null
  } catch (err) {
    actionMessage.value = { ok: false, text: `保存失败：${String(err)}` }
  }
}

async function testConnection(): Promise<void> {
  const model = activeModel.value
  if (!model) return
  testing.value = true
  testMessage.value = null
  try {
    await invoke('llm_probe', { modelId: model.id })
    testMessage.value = { ok: true, text: '连接成功' }
  } catch (err) {
    testMessage.value = { ok: false, text: String(err) }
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

.model-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.model-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--md-sys-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  background: var(--md-sys-color-surface-container-lowest, #fff);
  cursor: pointer;
}

.model-row:hover {
  background: var(--md-sys-color-surface-container, #f1f3f6);
}

.model-row.is-active {
  border-color: var(--md-sys-color-primary, #0b57d0);
}

.model-name {
  font-weight: 600;
}

.tag {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--md-sys-color-surface-container-high, #e9eef6);
  font-size: var(--dp-font-xs, 11px);
  opacity: 0.75;
}

.tag.is-active {
  background: var(--md-sys-color-primary, #0b57d0);
  color: var(--md-sys-color-on-primary, #ffffff);
  opacity: 1;
}

.tag.is-warn {
  color: var(--md-sys-color-error, #b3261e);
  opacity: 1;
}

.row-actions {
  display: flex;
  gap: 6px;
  margin-left: auto;
}

.model-add {
  align-self: flex-start;
  padding: 7px 12px;
  border: 1px dashed var(--md-sys-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  background: transparent;
  color: inherit;
  font-size: var(--dp-font-sm, 12px);
  cursor: pointer;
}

.model-add:hover {
  background: var(--md-sys-color-surface-container, #f1f3f6);
}
</style>
