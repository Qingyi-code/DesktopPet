<template>
  <div class="dp-card" :class="{ 'is-editing': editing }">
    <div class="dp-card-body">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  editing?: boolean
}>()
</script>

<style>
.dp-card {
  height: 100%;
  width: 100%;
  padding: 10px;
  border-radius: var(--dp-shape-radius-md);
  background: var(--dp-color-surface-container);
  /* 毛玻璃：对背后的面板壁纸图层做高斯模糊；WKWebView 需要 -webkit- 前缀 */
  -webkit-backdrop-filter: blur(var(--dp-card-blur, 0px));
  backdrop-filter: blur(var(--dp-card-blur, 0px));
  overflow: hidden;
  opacity: var(--dp-card-opacity, 1);
  transition: background 140ms ease, opacity 140ms ease;
}

/* 面板设置写到 html 根上：值为 block/none，供无影 DOM 的宿主标题使用 */
.dp-card .dp-card-title {
  display: var(--dp-card-show-title, block);
}

.dp-card:hover {
  background: var(--dp-color-surface-container-high);
}

.dp-card-body {
  height: 100%;
  overflow: hidden;
  position: relative;
}

/* 编辑态：内容层彻底不接事件，消除"点内容还是拖卡片"的歧义 */
.dp-card.is-editing .dp-card-body {
  pointer-events: none;
  opacity: 0.55;
}
</style>
