<script setup>
import { nextTick, ref, watch } from 'vue'
import { canSend, MAX_IMAGES } from './chat-core.js'

const props = defineProps({ chat: { type: Object, required: true } })

const fileInput = ref(null)
const inputEl = ref(null)

// 旧 1076：新建/切换会话后回到输入框；旧 send finally：发送结束后同样回到输入框。
// 切换会话旧版不聚焦，这里一并聚焦（无害的小便利）
watch(
  () => props.chat.currentId,
  () => {
    if (!props.chat.busy) nextTick(() => inputEl.value?.focus())
  }
)
watch(
  () => props.chat.busy,
  (busy) => {
    if (!busy) nextTick(() => inputEl.value?.focus())
  }
)

// 旧 1236-1241：清空 value 才能再次选同一张图
const onFileChange = (event) => {
  const files = Array.from(event.target.files || [])
  event.target.value = ''
  void props.chat.addFiles(files)
}

// 旧 1168-1175：中文输入法用 Enter 上屏候选词，那不是发送
const onKeydown = (event) => {
  if (event.isComposing || event.keyCode === 229) return
  if (event.key !== 'Enter' || event.shiftKey) return
  event.preventDefault()
  if (props.chat.busy) return
  void props.chat.send()
}
</script>

<template>
  <div>
    <p v-show="chat.hint !== ''" class="chat-hint">{{ chat.hint }}</p>
    <div class="chat-llm-bar">
      <label>
        模型
        <md-outlined-select
          class="chat-llm-select"
          menu-positioning="fixed"
          aria-label="模型"
          :value="chat.currentModel()?.id || ''"
          @change="chat.setModel($event.target.value)"
        >
          <md-select-option v-if="chat.models.length === 0" value="">
            <div slot="headline">{{ chat.modelsError || '未配置模型' }}</div>
          </md-select-option>
          <md-select-option v-for="m in chat.models" :key="m.id" :value="m.id">
            <div slot="headline">{{ m.name }}</div>
          </md-select-option>
        </md-outlined-select>
      </label>
      <label>
        思考
        <md-outlined-select
          class="chat-llm-select"
          menu-positioning="fixed"
          aria-label="思考"
          :value="chat.currentThinking()"
          :disabled="chat.thinkingChoices().length <= 1"
          @change="chat.setThinking($event.target.value)"
        >
          <md-select-option v-for="t in chat.thinkingChoices()" :key="t.value" :value="t.value">
            <div slot="headline">{{ t.label }}</div>
          </md-select-option>
        </md-outlined-select>
      </label>
      <label>
        上下文
        <md-outlined-select
          class="chat-llm-select"
          menu-positioning="fixed"
          aria-label="上下文"
          :value="String(chat.currentContext())"
          :disabled="chat.contextDisabled()"
          @change="chat.setContext(Number($event.target.value))"
        >
          <md-select-option v-for="c in chat.contextChoices()" :key="c.value" :value="String(c.value)">
            <div slot="headline">{{ c.label }}</div>
          </md-select-option>
        </md-outlined-select>
      </label>
    </div>
    <div class="chat-compose">
      <div v-show="chat.attachments.length > 0" class="chat-attach-strip">
        <div v-for="entry in chat.attachments" :key="entry.name" class="chat-attach">
          <img :src="entry.url" alt="" />
          <button
            type="button"
            class="chat-attach-del"
            title="移除"
            @click="chat.removeAttachment(entry.name)"
          >
            ×
          </button>
        </div>
      </div>
      <div class="chat-compose-row">
        <md-icon-button
          class="chat-plus"
          aria-label="添加图片"
          title="添加图片"
          :disabled="chat.locked() || chat.attachments.length >= MAX_IMAGES"
          @click="fileInput.click()"
        >
          +
        </md-icon-button>
        <input
          ref="fileInput"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          hidden
          @change="onFileChange"
        />
        <textarea
          ref="inputEl"
          class="chat-input"
          placeholder="说点什么…"
          rows="1"
          :value="chat.draft"
          @input="chat.draft = $event.target.value"
          @keydown="onKeydown"
        ></textarea>
        <md-filled-button
          type="button"
          :disabled="chat.busy ? false : chat.locked() || !canSend(chat.draft, chat.busy, chat.attachments.length)"
          @click="chat.onSendClick()"
        >
          {{ chat.busy ? '停止' : '发送' }}
        </md-filled-button>
      </div>
    </div>
  </div>
</template>
