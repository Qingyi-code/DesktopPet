<script setup>
defineProps({ chat: { type: Object, required: true } })
</script>

<template>
  <div class="chat-entry" @click="chat.openWindow()">
    <div class="chat-entry-icon">💬</div>
    <p class="chat-entry-title">点击开始聊天</p>
    <p class="chat-entry-hint">在独立窗口里对话</p>
    <p class="chat-entry-note">{{ chat.entryNote }}</p>
  </div>
</template>
