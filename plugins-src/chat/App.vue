<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import { useChat } from './useChat.js'
import EntryCard from './EntryCard.vue'
import ChatWindow from './ChatWindow.vue'

const props = defineProps({ ctx: { type: Object, required: true } })
const chat = useChat(props.ctx)

// ctx.isExpanded 在每次挂载里是定值（宿主销毁重建实例而不是换 prop），一次分流即可
onMounted(() => {
  if (props.ctx.isExpanded) chat.init()
})
onBeforeUnmount(() => chat.dispose())
</script>

<template>
  <EntryCard v-if="!props.ctx.isExpanded" :chat="chat" />
  <ChatWindow v-else :chat="chat" />
</template>
