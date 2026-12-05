<script setup lang="ts">
defineProps<{
  name: string
  value: string
  checked: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{
  change: [value: string]
}>()
</script>

<template>
  <label class="dp-choice">
    <input
      type="radio"
      class="dp-dot"
      :name="name"
      :value="value"
      :checked="checked"
      :disabled="disabled"
      @change="emit('change', ($event.target as HTMLInputElement).value)"
    />
    <slot />
  </label>
</template>

<style scoped>
/*
 * checkbox 与 radio 统一为「圆形打点」：保留原生 input 的语义与键盘行为，
 * 只用 appearance: none 自绘外观。尺寸/配色与 DpCheck 保持逐字一致。
 */
.dp-dot {
  appearance: none;
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin: 0;
  border: 1.5px solid var(--dp-color-outline-variant, #c9d2de);
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
  transition: border-color 140ms ease, background 140ms ease;
}

.dp-dot:hover:not(:disabled) {
  background: var(--dp-color-surface-container-high, #e9eef6);
}

.dp-dot:checked {
  border-color: var(--dp-color-primary, #0b57d0);
}

.dp-dot:checked::before {
  content: '';
  display: block;
  width: 6px;
  height: 6px;
  margin: 3px;
  border-radius: 50%;
  background: var(--dp-color-primary, #0b57d0);
}

.dp-dot:focus-visible {
  outline: 2px solid var(--dp-color-primary, #0b57d0);
  outline-offset: 2px;
}

.dp-dot:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.dp-choice {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 12px;
}

.dp-choice:has(.dp-dot:disabled) {
  cursor: not-allowed;
}
</style>
