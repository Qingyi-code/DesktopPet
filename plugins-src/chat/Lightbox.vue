<script setup>
import { onBeforeUnmount, onMounted } from 'vue'

defineProps({ src: { type: String, default: '' } })

const emit = defineEmits(['close'])

// 旧 1266-1270：Esc 关闭；监听器的生命周期归这个组件
const onEsc = (event) => {
  if (event.key !== 'Escape') return
  event.preventDefault()
  emit('close')
}

onMounted(() => document.addEventListener('keydown', onEsc))
onBeforeUnmount(() => document.removeEventListener('keydown', onEsc))
</script>

<template>
  <div v-show="src !== ''" class="chat-lightbox" @click="emit('close')">
    <img :src="src" alt="" />
  </div>
</template>
