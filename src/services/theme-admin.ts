import { invoke } from '@tauri-apps/api/core'

type Invoker = (command: string, args?: unknown) => Promise<unknown>

export interface PickedThemeFile {
  name: string
  contents: string
}

/**
 * 弹系统文件对话框选一个主题 JSON。取消返回 `null`——取消不是错误，
 * 调用方据此保持界面不动。
 */
export async function importThemeFile(
  invokeFn: Invoker = invoke as Invoker
): Promise<PickedThemeFile | null> {
  try {
    const value = await invokeFn('theme_import')
    if (typeof value !== 'object' || value === null) return null
    const { name, contents } = value as { name?: unknown; contents?: unknown }
    if (typeof name !== 'string' || typeof contents !== 'string') return null
    return { name, contents }
  } catch (err) {
    throw new Error(`主题文件读取失败：${String(err)}`)
  }
}

/** 弹保存对话框写主题 JSON，返回落地路径；取消或返回形状不对都当 `null`。 */
export async function exportThemeFile(
  name: string,
  contents: string,
  invokeFn: Invoker = invoke as Invoker
): Promise<string | null> {
  try {
    const value = await invokeFn('theme_export', { name, contents })
    return typeof value === 'string' ? value : null
  } catch (err) {
    throw new Error(`主题文件写入失败：${String(err)}`)
  }
}
