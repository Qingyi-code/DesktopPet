<template>
  <div class="card-placeholder">
    <span class="card-placeholder-title">{{ title }}</span>
    <span class="card-placeholder-message">{{ message }}</span>
    <md-text-button type="button" class="card-placeholder-action" @click="emitAction">
      {{ state === 'expanded' ? '点击聚焦' : '重试' }}
    </md-text-button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

/**
 * 占位态由宿主画，插件不参与——它此刻没有 mount，画不了任何东西（§8.3.3）。
 * 两种状态的骨架必须一致，只有文案与按钮含义不同：外观一变，用户会以为实例被换掉了。
 */
const props = defineProps<{
  state: 'expanded' | 'failed'
  title: string
  message?: string
}>()

const emit = defineEmits<{
  focus: []
  retry: []
}>()

const message = computed(() => {
  if (props.state === 'expanded') return '已在独立窗口打开'
  return props.message || '插件加载失败'
})

function emitAction(): void {
  if (props.state === 'expanded') emit('focus')
  else emit('retry')
}
</script>

<style>
.card-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 100%;
  padding: 4px;
  text-align: center;
}

.card-placeholder-title {
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
  color: var(--md-sys-color-on-surface-variant);
}

.card-placeholder-message {
  font-size: var(--md-sys-typescale-body-small-size, 0.75rem);
  color: var(--md-sys-color-on-surface-variant);
  /* 错误文案可能很长，卡片只有 100px 高，最多两行 */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.card-placeholder-action {
  margin-top: 2px;
  font-size: var(--md-sys-typescale-body-small-size, 0.75rem);
}
</style>
