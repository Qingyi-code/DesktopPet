import { resolveScheme, toCssVars } from './compile'
import { currentOf } from './library'
import { notifyScheme } from './scheme'
import type { SchemeName, ThemeFile } from './types'
import type { ColorMode, Settings } from '../services/settings'
import defaultThemeJson from './default.json'

/** 只用到这几样，测试里给个普通对象就够，不必有 DOM */
export interface ThemeTarget {
  style: {
    setProperty(name: string, value: string): void
    removeProperty(name: string): void
  }
  dataset: Record<string, string | undefined>
}

export interface ThemeRuntime {
  apply(theme: ThemeFile, mode: ColorMode): SchemeName
  dispose(): void
}

function documentTarget(): ThemeTarget | null {
  if (typeof document === 'undefined') return null
  return document.documentElement as unknown as ThemeTarget
}

export function createThemeRuntime(opts: {
  systemDark: () => boolean
  root?: ThemeTarget
  onSchemeResolved?: (scheme: SchemeName) => void
}): ThemeRuntime {
  const target = opts.root ?? documentTarget()
  const applied: string[] = []
  let signature = ''

  return {
    apply(theme, mode) {
      const scheme = resolveScheme(mode, opts.systemDark())
      const vars = toCssVars(theme, scheme)
      const signatureOf = Object.keys(vars)
        .sort()
        .map((name) => `${name}=${vars[name]}`)
        .join(';')
      const next = `${scheme}|${signatureOf}`
      // 广播是给插件重绘用的，只有真的变了才值得惊动它们
      if (next === signature) return scheme
      signature = next

      if (target) {
        for (const [name, value] of Object.entries(vars)) {
          target.style.setProperty(name, value)
          if (!applied.includes(name)) applied.push(name)
        }
        // 上一套主题独有的变量要撤掉，否则会残留
        for (const name of [...applied]) {
          if (!(name in vars)) {
            target.style.removeProperty(name)
            applied.splice(applied.indexOf(name), 1)
          }
        }
        target.dataset.scheme = scheme
      }

      notifyScheme(scheme)
      opts.onSchemeResolved?.(scheme)
      return scheme
    },

    dispose() {
      if (target) {
        for (const name of applied) target.style.removeProperty(name)
        delete target.dataset.scheme
      }
      applied.length = 0
      signature = ''
    },
  }
}

/**
 * 两个窗口各跑一份：任何窗口都靠 `dp://settings-changed` 广播重新读设置，
 * 不共享内存状态——共享就得处理"谁是主"的问题。
 */
export async function initThemeBridge(deps: {
  /** 不传就用内置 default.json */
  builtin?: ThemeFile
  load: () => Promise<Settings>
  listen: (cb: () => void) => Promise<() => void>
  systemDark: () => boolean
  /** 系统明暗变化的订阅；不传就只在设置广播时重算 */
  watchSystem?: (cb: () => void) => () => void
  root?: ThemeTarget
}): Promise<{ runtime: ThemeRuntime; dispose: () => void }> {
  const builtin = deps.builtin ?? (defaultThemeJson as unknown as ThemeFile)
  const runtime = createThemeRuntime({
    systemDark: deps.systemDark,
    root: deps.root,
  })

  const applyFrom = (settings: Settings): void => {
    runtime.apply(currentOf(settings.general, builtin), settings.general.colorMode)
  }

  applyFrom(await deps.load())

  const off = await deps.listen(() => {
    void deps.load().then(applyFrom).catch((err) => {
      console.warn('[theme] 重新读取设置失败，保持当前主题', err)
    })
  })

  // 只在"跟随系统"时响应：用户明确选了浅色/深色就别被系统切换推翻
  const offSystem = deps.watchSystem?.(() => {
    void deps.load()
      .then((settings) => {
        if (settings.general.colorMode === 'system') applyFrom(settings)
      })
      .catch((err) => {
        console.warn('[theme] 系统明暗变化后重新读取设置失败，保持当前主题', err)
      })
  })

  return {
    runtime,
    dispose: () => {
      off()
      offSystem?.()
      runtime.dispose()
    },
  }
}
