import { resolveScheme, toCssVars } from './compile'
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
  apply(themeId: string, mode: ColorMode): SchemeName
  dispose(): void
}

function documentTarget(): ThemeTarget | null {
  if (typeof document === 'undefined') return null
  return document.documentElement as unknown as ThemeTarget
}

export function createThemeRuntime(opts: {
  builtin: ThemeFile
  custom: ThemeFile[]
  systemDark: () => boolean
  root?: ThemeTarget
  onSchemeResolved?: (scheme: SchemeName) => void
}): ThemeRuntime {
  const target = opts.root ?? documentTarget()
  const applied: string[] = []

  const findTheme = (themeId: string): ThemeFile => {
    const hit = opts.custom.find((theme) => theme.id === themeId)
    if (hit) return hit
    if (themeId !== opts.builtin.id) {
      console.warn(`[theme] 找不到主题 ${themeId}，已回落默认`)
    }
    return opts.builtin
  }

  return {
    apply(themeId, mode) {
      const theme = findTheme(themeId)
      const scheme = resolveScheme(mode, opts.systemDark())
      if (!target) return scheme

      const vars = toCssVars(theme, scheme)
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
      opts.onSchemeResolved?.(scheme)
      return scheme
    },

    dispose() {
      if (target) {
        for (const name of applied) target.style.removeProperty(name)
        delete target.dataset.scheme
      }
      applied.length = 0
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
  custom?: ThemeFile[]
  root?: ThemeTarget
}): Promise<{ runtime: ThemeRuntime; dispose: () => void }> {
  const runtime = createThemeRuntime({
    builtin: deps.builtin ?? (defaultThemeJson as unknown as ThemeFile),
    custom: deps.custom ?? [],
    systemDark: deps.systemDark,
    root: deps.root,
  })

  const applyFrom = (settings: Settings): void => {
    runtime.apply(settings.general.themeId, settings.general.colorMode)
  }

  applyFrom(await deps.load())

  const off = await deps.listen(() => {
    void deps.load().then(applyFrom).catch((err) => {
      console.warn('[theme] 重新读取设置失败，保持当前主题', err)
    })
  })

  return {
    runtime,
    dispose: () => {
      off()
      runtime.dispose()
    },
  }
}
