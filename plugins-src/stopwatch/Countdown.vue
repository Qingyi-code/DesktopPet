<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { clampDurationMinutes, formatCountdown } from './time.js'

const props = defineProps({ ctx: { type: Object, required: true } })

const DEFAULT_MINUTES = 5
const durationMinutes = ref(DEFAULT_MINUTES)
const remainingMs = ref(DEFAULT_MINUTES * 60_000)
const running = ref(false)

const display = computed(() => formatCountdown(remainingMs.value))
const durationMs = computed(() => durationMinutes.value * 60_000)

let deadline = 0
let timer = 0
let finished = false
let hydrated = false

const stopTimer = () => {
  if (timer) {
    window.clearInterval(timer)
    timer = 0
  }
}

const setDuration = (minutes) => {
  stopTimer()
  running.value = false
  finished = false
  durationMinutes.value = minutes
  remainingMs.value = minutes * 60_000
}

const finish = () => {
  if (finished) return
  finished = true
  stopTimer()
  running.value = false
  remainingMs.value = 0
  props.ctx.services
    .notify({
      title: '倒计时结束',
      body: `${durationMinutes.value} 分钟倒计时结束`,
    })
    .catch(() => undefined)
}

const tick = () => {
  remainingMs.value = Math.max(0, deadline - Date.now())
  if (remainingMs.value === 0) finish()
}

const start = () => {
  if (running.value) return
  if (remainingMs.value === 0) {
    remainingMs.value = durationMs.value
    finished = false
  }
  deadline = Date.now() + remainingMs.value
  running.value = true
  timer = window.setInterval(tick, 31)
}

const pause = () => {
  if (!running.value) return
  remainingMs.value = Math.max(0, deadline - Date.now())
  stopTimer()
  running.value = false
}

const reset = () => {
  setDuration(durationMinutes.value)
}

const onDurationChange = (event) => {
  hydrated = true
  const raw = event.target.value === '' ? undefined : Number(event.target.value)
  const next = clampDurationMinutes(raw)
  setDuration(next)
  event.target.value = String(next)
  props.ctx.services.storage.set('durationMinutes', next).catch(() => undefined)
}

const toggle = () => {
  if (running.value) pause()
  else start()
}

onMounted(async () => {
  const saved = await props.ctx.services.storage.get('durationMinutes').catch(() => undefined)
  if (!hydrated) {
    setDuration(clampDurationMinutes(saved))
    hydrated = true
  }
})

onBeforeUnmount(() => {
  stopTimer()
})
</script>

<template>
  <div class="tm">
    <label class="tm-duration">
      <input
        class="tm-field"
        type="number"
        min="1"
        max="99"
        step="1"
        :value="durationMinutes"
        :disabled="running"
        @change="onDurationChange"
      />
      <span>分钟</span>
    </label>
    <div class="tm-time">{{ display }}</div>
    <div class="tm-actions">
      <button class="tm-btn" type="button" @click="toggle">
        {{ running ? '暂停' : remainingMs === 0 ? '重新开始' : '开始' }}
      </button>
      <button
        class="tm-btn secondary"
        type="button"
        :disabled="remainingMs === durationMs"
        @click="reset"
      >
        重置
      </button>
    </div>
  </div>
</template>
