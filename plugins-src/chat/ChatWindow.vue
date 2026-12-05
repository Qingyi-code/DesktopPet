<script setup>
import { computed, onMounted, ref } from 'vue'
import { countImages } from './chat-core.js'
import { CURRENT_ARM } from './useChat.js'
import SidebarPanel from './SidebarPanel.vue'
import MessageList from './MessageList.vue'
import ComposeBox from './ComposeBox.vue'
import Lightbox from './Lightbox.vue'
import AssistantPanel from './AssistantPanel.vue'

const props = defineProps({ chat: { type: Object, required: true } })

const shellEl = ref(null)

// 侧栏开合初始判定：宽窗口默认打开，窄窗口默认收起（一次性判定，不做 resize 监听）
onMounted(() => {
  props.chat.sideOpen = (shellEl.value?.clientWidth ?? 0) >= 760
})

// 旧 643-646
const count = computed(() => {
  const images = countImages(props.chat.history)
  return images > 0 ? `${props.chat.history.length} 条 · 图 ${images} 张` : `${props.chat.history.length} 条`
})

// 旧 1243-1250：粘贴的图走同一套添加流程
const onPaste = (event) => {
  const files = Array.from(event.clipboardData?.files || []).filter((file) =>
    String(file.type).startsWith('image/')
  )
  if (files.length === 0) return
  event.preventDefault()
  void props.chat.addFiles(files)
}

// 旧 1252-1257
const onDragOver = (event) => {
  const types = Array.from(event.dataTransfer?.types || [])
  if (!types.includes('Files')) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'copy'
}

// 旧 1259-1264
const onDrop = (event) => {
  const files = Array.from(event.dataTransfer?.files || [])
  if (files.length === 0) return
  event.preventDefault()
  void props.chat.addFiles(files)
}
</script>

<template>
  <div ref="shellEl" class="chat-shell" @paste="onPaste" @dragover="onDragOver" @drop="onDrop">
    <SidebarPanel :chat="chat" />
    <main class="chat-main">
      <button v-if="!chat.sideOpen" type="button" class="chat-drawer" title="会话列表" @click="chat.toggleSide()">☰</button>
      <MessageList :chat="chat" />
      <ComposeBox :chat="chat" />
      <div class="chat-foot">
        <button
          type="button"
          class="chat-clear"
          :disabled="chat.locked()"
          :class="{ 'is-armed': chat.armedId === CURRENT_ARM }"
          @click="chat.armDelete(CURRENT_ARM)"
        >
          {{ chat.armedId === CURRENT_ARM ? '确认删除？' : '删除对话' }}
        </button>
        <span class="chat-notice">{{ chat.notice }}</span>
        <span class="chat-count">{{ count }}</span>
      </div>
    </main>
    <Lightbox :src="chat.lightboxSrc" @close="chat.closeLightbox()" />
    <AssistantPanel :chat="chat" />
  </div>
</template>
