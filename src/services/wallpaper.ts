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
