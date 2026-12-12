<script setup lang="ts">
defineProps<{
  label: string
  /** 行注释：绝对定位在标签下方，不参与行布局 */
  comment?: string
  /** 行高档位：映射 --dp-row-height-* */
  size?: 'xs' | 'sm' | 'md' | 'lg'
}>()
</script>

<template>
  <div :class="['dp-row', `dp-row--${size ?? 'md'}`]">
    <div class="dp-row-label-wrap">
      <span class="dp-row-label">{{ label }}<span v-if="comment" class="dp-row-comment">{{ comment }}</span></span>
    </div>
    <div class="dp-row-field"><slot /></div>
  </div>
</template>

<style scoped>
.dp-row {
  border: 1px solid red;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--dp-space-3, 12px);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
}

.dp-row--xs {
  height: var(--dp-row-height-xs, 40px);
}

.dp-row--sm {
  height: var(--dp-row-height-sm, 48px);
}

.dp-row--md {
  height: var(--dp-row-height-md, 56px);
}

.dp-row--lg {
  height: var(--dp-row-height-lg, 64px);
}

.dp-row-label-wrap {
  /* border: 1px solid green; */
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  height: 100%;
  min-width: 104px;
}

.dp-row-label {
  position: relative;
  display: block;
  white-space: nowrap;
  font-size: var(--md-sys-typescale-title-medium-size, 1rem);
  font-weight: var(--md-sys-typescale-title-medium-weight, 500);
  line-height: var(--md-sys-typescale-title-medium-line-height, 1.5rem);
  color: var(--md-sys-color-on-surface, #1a1b21);
}

.dp-row-comment {
  position: absolute;
  top: 100%;
  left: 0;
  display: block;
  white-space: nowrap;
  font-size: var(--md-sys-typescale-label-small-size, 0.6875rem);
  line-height: var(--md-sys-typescale-body-small-line-height, 1rem);
  color: var(--md-sys-color-outline, #757780);
}

.dp-row-field {
  /* border: 1px solid blue; */
  display: flex;
  align-items: center;
  gap: var(--dp-space-2, 8px);
  flex-wrap: wrap;
  min-width: 0;
}
</style>
