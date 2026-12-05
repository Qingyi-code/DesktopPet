import { invoke } from '@tauri-apps/api/core'

type Invoker = (command: string, args?: unknown) => Promise<unknown>

/**
 * 弹系统文件对话框选一张壁纸，Rust 侧拷进 appData/wallpaper/ 并清理旧文件。
 * 取消返回 `null`——取消不是错误，调用方据此保持界面不动。
 */
export async function pickWallpaper(
  oldName: string | null,
  invokeFn: Invoker = invoke as Invoker
): Promise<string | null> {
  let value: unknown
  try {
    value = await invokeFn('wallpaper_import', { oldName })
  } catch (err) {
    throw new Error(`壁纸选取失败：${String(err)}`)
  }
  return typeof value === 'string' ? value : null
}

/**
 * 写进 `--dp-panel-bg-image` 的值。只能是**纯 url()**：`center / cover no-repeat`
 * 属于 background 简写的专属语法，混进 background-image 长写法会让整条声明
 * 在计算值阶段失效（IACVT），壁纸永远不渲染。位置/尺寸/重复由消费方静态声明。
 */
export function wallpaperBgValue(url: string): string | null {
  return url ? `url("${url}")` : null
}
