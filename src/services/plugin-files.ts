import { invoke } from '@tauri-apps/api/core'
import type { FileEntry, FileService, FileUsage, PickedFile } from '../lib/plugin-api'
import { defaultResolver } from './app-paths'

export type { FileEntry, FileService, FileUsage, PickedFile }

type Invoker = (command: string, args?: unknown, opts?: unknown) => Promise<unknown>

interface SavedFile {
  name: string
  size: number
  mime: string
}

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'application/json': 'json',
}

/** 扩展名从 `blob.type` 推断，推断不出用 `bin`（§8.5.3） */
export function extFromMime(mime: string): string {
  return MIME_EXT[mime.split(';')[0].trim().toLowerCase()] ?? 'bin'
}

/**
 * 文件写者只有 Rust：前端把字节发过去、把 name 拿回来（§8.5.3）。
 * `url()` 必须是同步的，所以绝对路径来自启动时缓存好的 appDataDir。
 */
export function createFileService(
  pluginId: string,
  instanceId: string,
  // `invoke` 是泛型，签名比 Invoker 窄，这里只放宽参数类型
  invokeFn: Invoker = invoke as Invoker
): FileService {
  const toPicked = (saved: SavedFile): PickedFile => ({
    name: saved.name,
    size: saved.size,
    mime: saved.mime,
    url: defaultResolver().fileUrl(pluginId, instanceId, saved.name),
  })

  return {
    async pick(opts) {
      // 对话框在 Rust 侧弹，选完由宿主复制进私有目录（§8.5.3）
      const saved = await invokeFn('plugin_files_pick', {
        pluginId,
        instanceId,
        accept: opts?.accept ?? [],
        multiple: opts?.multiple ?? false,
      })
      return (Array.isArray(saved) ? (saved as SavedFile[]) : []).map(toPicked)
    },

    async save(blob, opts) {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const ext = opts?.ext ?? extFromMime(blob.type)
      const saved = (await invokeFn('plugin_files_save', bytes, {
        headers: {
          'x-plugin-id': pluginId,
          'x-instance-id': instanceId,
          'x-ext': ext,
        },
      })) as SavedFile
      return toPicked(saved)
    },

    url(name) {
      return defaultResolver().fileUrl(pluginId, instanceId, name)
    },

    async list() {
      const entries = await invokeFn('plugin_files_list', { pluginId, instanceId })
      return Array.isArray(entries) ? (entries as FileEntry[]) : []
    },

    async remove(name) {
      // name 原样透传：文件名由宿主生成，插件不许自己拼路径（§8.5.3）
      await invokeFn('plugin_files_remove', { pluginId, instanceId, name })
    },

    async usage() {
      const usage = (await invokeFn('plugin_files_usage', { pluginId })) as FileUsage
      return usage ?? { bytes: 0, limitBytes: 0, fileCount: 0 }
    },
  }
}
