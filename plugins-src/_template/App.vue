<script setup>
import { ref } from 'vue'

// 别在这个文件里写 <style>：lib 模式会把 SFC 样式抽成 dist/style.css，
// 而宿主只 import 入口 JS，那个文件永远不会被加载。样式统一写在 index.js 的 STYLE 里。
const count = ref(0)
</script>

<template>
  <div class="tpl">
    <p class="tpl-title">空白模板</p>
    <md-filled-button type="button" @click="count++">点了 {{ count }} 次</md-filled-button>
  </div>
</template>
