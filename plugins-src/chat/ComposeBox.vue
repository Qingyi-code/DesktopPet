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
        <button
          type="button"
          class="chat-plus"
          title="添加图片"
          :disabled="chat.locked() || chat.attachments.length >= MAX_IMAGES"
          @click="fileInput.click()"
        >
          +
        </button>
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
        <button
          type="button"
          class="chat-btn"
          :class="{ 'is-stop': chat.busy }"
          :title="chat.busy ? '停止' : '发送'"
          :disabled="chat.busy ? false : chat.locked() || !canSend(chat.draft, chat.busy, chat.attachments.length)"
          @click="chat.onSendClick()"
        >
          {{ chat.busy ? '■' : '↑' }}
        </button>
      </div>
    </div>
  </div>
</template>
