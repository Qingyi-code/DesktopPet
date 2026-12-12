<template>
  <div class="window-frame">
    <header class="window-bar" data-tauri-drag-region>
      <span class="window-title" data-tauri-drag-region>{{ title }}</span>
      <div class="window-toolbar"><slot name="toolbar" /></div>
      <md-icon-button type="button" class="window-close" aria-label="关闭" @click="emit('close')">
        ×
      </md-icon-button>
    </header>
    <main class="window-body"><slot /></main>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
</script>

<style scoped>
.window-frame {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100vh;
  /* 颜色兜底与壁纸图层分开写：壁纸图加载失败时仍显示主题背景色，不透出桌面。
     位置/尺寸/重复写死在这里——它们是 background 简写专属语法，
     混进 background-image 长写法的变量值会让整条声明失效（IACVT） */
  background-color: var(--md-sys-color-surface);
  background-image: var(--dp-panel-bg-image, none);
  background-position: center;
  background-size: cover;
  background-repeat: no-repeat;
  color: var(--md-sys-color-on-surface);
  /* decorations: false 的窗口在 macOS 上是直角，只能靠透明窗口 + 圆角裁出原生轮廓 */
  border-radius: var(--dp-window-radius, 10px);
  overflow: hidden;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.window-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  flex: 0 0 40px;
  padding: 0 8px 0 16px;
  user-select: none;
  -webkit-user-select: none;
}

.window-title {
  /* font-family: var(--md-sys-typescale-headline-large-font), system-ui, sans-serif; */
  font-size: var(--md-sys-typescale-headline-large-size);
  /* font-weight: var(--md-sys-typescale-headline-large-weight, 400);
  line-height: var(--md-sys-typescale-headline-large-line-height, 40px);
  letter-spacing: var(--md-sys-typescale-headline-large-tracking, 0); */
}

.window-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}

/*
 * 不设 overflow、不定位：面板里的抽屉与撤销条是 position: absolute，
 * 要以 .window-frame 为参照落在标题栏下方。
 */
.window-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
</style>
