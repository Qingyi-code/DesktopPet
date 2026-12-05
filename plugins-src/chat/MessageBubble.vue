<script setup>
defineProps({
  message: { type: Object, required: true },
  chat: { type: Object, required: true },
})

defineEmits(['zoom'])
</script>

<template>
  <div class="chat-row" :class="`is-${message.role}`">
    <div class="chat-bubble">
      <div v-if="message.images && message.images.length > 0" class="chat-thumbs">
        <button
          v-for="image in message.images"
          :key="image.name"
          type="button"
          class="chat-thumb"
          @click="$emit('zoom', chat.fileUrl(image.name))"
        >
          <img :src="chat.fileUrl(image.name)" alt="" />
        </button>
      </div>
      <div v-if="message.content !== ''" class="chat-text">{{ message.content }}</div>
    </div>
  </div>
</template>
