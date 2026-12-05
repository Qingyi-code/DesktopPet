import { convertFileSrc } from '@tauri-apps/api/core'
import { appDataDir } from '@tauri-apps/api/path'

/**
 * 插件资源的绝对路径只在这里拼。`asset()` 对插件是同步签名（§8.4.3），
 * 但 `appDataDir()` 是异步的，所以启动时先缓存一份根目录。
 */
export interface PathResolver {
  /** 插件目录内的只读资源，如 `img/bg.png` → asset URL */
  assetUrl(pluginId: string, rel: string): string
  /** 插件私有媒体目录，如 `a.png` → asset URL */
  fileUrl(pluginId: string, instanceId: string, name: string): string
  /** 壁纸文件名（appData/wallpaper/ 下）→ asset URL */
  wallpaperUrl(name: string): string
}

const EMPTY_RESOLVER: PathResolver = {
  assetUrl: () => '',
  fileUrl: () => '',
  wallpaperUrl: () => '',
}

/**
 * 拒绝绝对路径、反斜杠与任何 `..` 段。这里不 encode：编码交给 `convertFileSrc`，
 * 提前 encode 会让带空格的文件名被双重编码。
 */
export function normalizeRelPath(rel: string): string | null {
  if (!rel) return null
  if (rel.startsWith('/') || rel.includes('\\')) return null
  const parts = rel.split('/')
  if (parts.some((part) => part === '..')) return null
  if (parts.every((part) => part === '' || part === '.')) return null
  return rel
}

function join(base: string, ...segments: string[]): string {
  const trimmed = base.replace(/\/+$/, '')
  return [trimmed, ...segments].join('/')
}

export function createPathResolver(opts: {
  appData: string
  convert?: (absolute: string) => string
}): PathResolver {
  const convert = opts.convert ?? convertFileSrc

  return {
    assetUrl(pluginId, rel) {
      const safe = normalizeRelPath(rel)
      if (!safe) return ''
      return convert(join(opts.appData, 'plugins', pluginId, safe))
    },
    fileUrl(pluginId, instanceId, name) {
      const safe = normalizeRelPath(name)
      if (!safe) return ''
      return convert(join(opts.appData, 'plugin-data', pluginId, 'files', instanceId, safe))
    },
    wallpaperUrl(name) {
      const safe = normalizeRelPath(name)
      if (!safe) return ''
      return convert(join(opts.appData, 'wallpaper', safe))
    },
  }
}

let resolver: PathResolver = EMPTY_RESOLVER
let initPromise: Promise<void> | null = null

/** 未初始化时返回空解析器：插件拿到空串，`<img>` 只是不显示，不会崩 */
export function defaultResolver(): PathResolver {
  return resolver
}

export function initAppPaths(deps: { appDataDir?: () => Promise<string> } = {}): Promise<void> {
  if (initPromise) return initPromise

  initPromise = (async () => {
    try {
      const dir = await (deps.appDataDir ?? appDataDir)()
      resolver = createPathResolver({ appData: dir })
    } catch (err) {
      console.warn('[app-paths] 取不到 appDataDir，插件资源不可用', err)
    }
  })()

  return initPromise
}
