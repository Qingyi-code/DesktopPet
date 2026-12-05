import { ref } from 'vue'
import type { Ref } from 'vue'
import { emit } from '@tauri-apps/api/event'
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../../services/settings'
import type { Settings, SettingsPatch } from '../../services/settings'

export const SETTINGS_CHANGED_EVENT = 'dp://settings-changed'

/** 只合并传进来的分组，未提的分组保持原样 */
export function applyPatch(current: Settings, patch: SettingsPatch): Settings {
  return {
    $version: current.$version,
    general: { ...current.general, ...patch.general },
    pet: { ...current.pet, ...patch.pet },
    panel: { ...current.panel, ...patch.panel },
    plugins: {
      ...current.plugins,
      ...patch.plugins,
      // 数组要显式复制：展开运算符合并数组会得到对象
      disabled: patch.plugins?.disabled
        ? [...patch.plugins.disabled]
        : [...current.plugins.disabled],
    },
    llm: { ...current.llm, ...patch.llm },
  }
}

export interface UseSettingsDeps {
  load?: () => Promise<Settings>
  save?: (next: Settings) => Promise<void>
  emit?: (event: string) => Promise<void>
}

/**
 * 设置在内存里只有这一份，改动**先落界面再落盘**：写盘失败就回滚，
 * 不让"看起来保存了其实没写"的状态留在屏幕上。
 */
export function useSettings(deps: UseSettingsDeps = {}): {
  settings: Ref<Settings>
  ready: Ref<boolean>
  update: (patch: SettingsPatch) => Promise<void>
} {
  const settings = ref<Settings>(structuredClone(DEFAULT_SETTINGS))
  const ready = ref(false)
  // 用户已经改过就别让慢一拍的读取把改动盖回去
  let touched = false

  void (deps.load ?? loadSettings)()
    .then((loaded) => {
      if (!touched) settings.value = loaded
    })
    .catch((err) => console.warn('[settings] 读取失败，使用默认设置', err))
    .finally(() => {
      ready.value = true
    })

  return {
    settings,
    ready,
    async update(patch) {
      touched = true
      const before = settings.value
      settings.value = applyPatch(before, patch)
      try {
        await (deps.save ?? saveSettings)(settings.value)
      } catch (err) {
        settings.value = before
        throw err
      }
      await (deps.emit ?? ((event: string) => emit(event)))(SETTINGS_CHANGED_EVENT)
    },
  }
}
