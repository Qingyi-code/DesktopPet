<script setup lang="ts">
defineProps<{
  /** title 提示用的主题 id */
  themeId: string
  name: string
  active: boolean
  /** 当前主题有未保存修改时显示红点 */
  dirty: boolean
  /** 5×2 网格：上排浅色 scheme、下排深色 scheme，各 5 个关键角色 */
  swatches: { light: string[]; dark: string[] }
}>()

const emit = defineEmits<{
  pick: []
  menu: [event: MouseEvent]
}>()
</script>

<template>
  <button
    type="button"
    class="card"
    :class="{ 'is-active': active }"
    :title="themeId"
    @click="emit('pick')"
    @contextmenu.prevent="emit('menu', $event)"
  >
    <span class="card-name">
      <span class="card-label">
        {{ name }}
        <span v-if="dirty" class="dot" />
      </span>
      <span v-if="active" class="check">✓</span>
    </span>
    <span class="swatch-grid">
      <span
        v-for="(color, index) in swatches.light"
        :key="`light-${index}`"
        class="swatch"
        :style="{ background: color || 'transparent' }"
      />
      <span
        v-for="(color, index) in swatches.dark"
        :key="`dark-${index}`"
        class="swatch"
        :style="{ background: color || 'transparent' }"
      />
    </span>
  </button>
</template>

<style scoped>
.card {
  width: 104px;
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-1, 4px);
  padding: 6px;
  border: 2px solid transparent;
  border-radius: var(--dp-shape-radius-md, 14px);
  background: var(--md-sys-color-surface-container-lowest, #fff);
  color: inherit;
  cursor: pointer;
  text-align: left;
}

.card:hover {
  background: var(--md-sys-color-surface-container-low, #f7f9fc);
}

.card.is-active {
  border-color: var(--md-sys-color-primary, #0b57d0);
}

.card-name {
  display: flex;
  align-items: center;
  gap: var(--dp-space-1, 4px);
  font-size: var(--md-sys-typescale-body-small-size, 0.75rem);
}

.card-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.check {
  color: var(--md-sys-color-primary, #0b57d0);
  font-weight: 700;
}

.dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-left: 4px;
  border-radius: 50%;
  background: var(--md-sys-color-error, #b3261e);
  vertical-align: middle;
}

.swatch-grid {
  /* 内层圆角 = 卡片圆角(md 14px) − 卡片内边距(6px)，走全局 token */
  border-radius: var(--dp-shape-radius-sm, 8px);
  overflow: hidden;
  flex: 1;
  width: 100%;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0;
}

.swatch {
  height: 100%;
}
</style>
