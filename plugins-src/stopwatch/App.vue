<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { formatElapsed } from './time.js'

defineProps({ ctx: { type: Object, required: true } })

const elapsed = ref(0)
const running = ref(false)

/** 累计到上一次暂停为止的毫秒数 */
let base = 0
let startedAt = 0
let timer = 0

const display = computed(() => formatElapsed(elapsed.value))

const start = () => {
  if (running.value) return
  startedAt = Date.now()
  running.value = true
  timer = setInterval(() => {
    elapsed.value = base + (Date.now() - startedAt)
  }, 31)
}

const stop = () => {
  if (!running.value) return
  clearInterval(timer)
  timer = 0
  base = elapsed.value
  running.value = false
}

const reset = () => {
  stop()
  base = 0
  elapsed.value = 0
}

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="tm">
    <div class="tm-time">{{ display }}</div>
    <div class="tm-actions">
      <button v-if="!running" class="tm-btn" type="button" @click="start">开始</button>
      <button v-else class="tm-btn" type="button" @click="stop">暂停</button>
      <button class="tm-btn secondary" type="button" :disabled="elapsed === 0" @click="reset">重置</button>
    </div>
  </div>
</template>
