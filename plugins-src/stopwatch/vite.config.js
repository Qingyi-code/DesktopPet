import { copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const here = fileURLToPath(new URL('.', import.meta.url))
const target = fileURLToPath(new URL('./dist', import.meta.url))

// emptyOutDir 会把 manifest.json 一起删掉，构建结束时补回去：
// 宿主安装时要求目录里同时有 manifest.json 和入口文件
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
    lib: { entry: `${here}index.js`, formats: ['es'], fileName: () => 'index.js' },
    outDir: target,
    emptyOutDir: true,
    // 单文件产物：CSS 不单独出文件，也不额外拆 chunk
    cssCodeSplit: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
