<script setup>
import { nextTick, ref, watch } from 'vue'
import MessageBubble from './MessageBubble.vue'

const props = defineProps({ chat: { type: Object, required: true } })

const logEl = ref(null)

// 新消息、流式增长都滚到底；图片加载会再改变高度，不追（与旧版一致）
watch(
  () => [props.chat.history.length, props.chat.tail ? props.chat.tail.text.length : 0],
  () => {
    nextTick(() => {
      if (logEl.value) logEl.value.scrollTop = logEl.value.scrollHeight
    })
  }
)
</script>

<template>
  <div ref="logEl" class="chat-log">
    <p v-if="chat.history.length === 0 && !chat.tail" class="chat-empty">开始聊点什么吧</p>
    <MessageBubble
      v-for="(message, i) in chat.history"
      :key="i"
      :message="message"
      :chat="chat"
      @zoom="chat.openLightbox"
    />
    <div v-if="chat.tail" class="chat-row is-assistant">
      <div
        class="chat-bubble"
        :class="{ 'is-streaming': chat.tail.kind === 'streaming', 'is-error': chat.tail.kind === 'error' }"
      >
        <div class="chat-text">{{ chat.tail.text }}</div>
      </div>
    </div>
  </div>
</template>
