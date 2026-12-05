<script setup>
import { onBeforeUnmount, onMounted, reactive } from 'vue'
import { createCountdownController } from './countdown-state.js'

const props = defineProps({ ctx: { type: Object, required: true } })

const state = reactive({
  durationMinutes: 5,
  remainingMs: 300_000,
  durationMs: 300_000,
  running: false,
  display: '05:00',
})

const controller = createCountdownController({
  storage: props.ctx.services.storage,
  notify: props.ctx.services.notify,
  onChange: (next) => Object.assign(state, next),
})

const onDurationChange = (event) => {
  const raw = event.target.value === '' ? undefined : Number(event.target.value)
  const next = controller.setDuration(raw)
  event.target.value = String(next)
  props.ctx.services.storage.set('durationMinutes', next).catch(() => undefined)
}

const toggle = () => {
  if (state.running) controller.pause()
  else controller.start()
}

const reset = () => controller.reset()

onMounted(() => {
  controller.hydrate()
})

onBeforeUnmount(() => {
  controller.dispose()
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
        :value="state.durationMinutes"
        :disabled="state.running"
        @change="onDurationChange"
      />
      <span>分钟</span>
    </label>
    <div class="tm-time">{{ state.display }}</div>
    <div class="tm-actions">
      <button class="tm-btn" type="button" @click="toggle">
        {{ state.running ? '暂停' : state.remainingMs === 0 ? '重新开始' : '开始' }}
      </button>
      <button
        class="tm-btn secondary"
        type="button"
        :disabled="state.remainingMs === state.durationMs"
        @click="reset"
      >
        重置
      </button>
    </div>
  </div>
</template>
