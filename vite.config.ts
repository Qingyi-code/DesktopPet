/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          // md-* 由宿主在 src/components/ui/m3/register.ts 注册，Vue 不当组件解析
          isCustomElement: (tag: string) => tag.startsWith('md-'),
        },
      },
    }),
  ],

  // MCU 0.4.0 的 ESM 产物里有不带扩展名的相对导入，Node 原生加载不了：
  // 测试里让 Vite 处理这个包，而不是外部化给 Node。
  test: {
    server: {
      deps: {
        inline: [/@material\/material-color-utilities/],
      },
    },
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
