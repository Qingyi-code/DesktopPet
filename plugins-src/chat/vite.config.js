import { fileURLToPath } from 'node:url'
import { copyFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 路径全部从本配置文件的位置推导，所以整个目录复制一份就能直接用，不用改这里
const here = fileURLToPath(new URL('.', import.meta.url))
const target = fileURLToPath(new URL('./dist', import.meta.url))

// emptyOutDir 会把 manifest.json 一起删掉，构建结束时补回去：
// 装插件时目录里必须同时有 manifest.json 和入口文件
const copyManifest = {
  name: 'copy-manifest',
  closeBundle() {
    copyFileSync(`${here}manifest.json`, `${target}/manifest.json`)
  },
}

export default defineConfig({
  root: here,
  plugins: [
    vue({
      template: {
        compilerOptions: { isCustomElement: (tag) => tag.startsWith('md-') },
      },
    }),
    copyManifest,
  ],
  // lib 模式故意不替换 process.env.NODE_ENV（留给下游打包器），
  // 但宿主是直接 import 产物、没有打包器，留着就是运行时 ReferenceError
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    // 宿主只 import 入口文件，所以必须压成一个 ESM 文件，不能有 sibling chunk
    lib: { entry: `${here}index.js`, formats: ['es'], fileName: () => 'index.js' },
    outDir: target,
    emptyOutDir: true,
    // CSS 不单独出文件（宿主不会加载 dist/style.css），也不额外拆 chunk
    cssCodeSplit: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
