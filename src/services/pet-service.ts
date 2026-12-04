import { emitTo } from '@tauri-apps/api/event'
import type { PetService } from '../lib/plugin-api'

export const PET_PLAY_EVENT = 'dp://pet-play'
export const PET_SAY_EVENT = 'dp://pet-say'
/** 设置页询问点击穿透是否可用；只有宠物窗口调用过系统 API 才知道 */
export const CLICK_THROUGH_QUERY_EVENT = 'dp://click-through-query'
export const CLICK_THROUGH_SUPPORT_EVENT = 'dp://click-through-support'

type Emitter = (target: string, event: string, payload: unknown) => Promise<void>

/**
 * 宠物窗口是另一个 webview，只能通过事件驱动（§8.5 `pet` 服务）。
 * 这里不校验状态名：合法性由宠物窗口的状态机判定，插件传错只该被丢弃。
 */
export function createPetService(emit: Emitter = emitTo): PetService {
  return {
    async play(state) {
      await emit('pet', PET_PLAY_EVENT, { state })
    },

    async say(text, ms = 4000) {
      await emit('pet', PET_SAY_EVENT, { text, ms })
    },
  }
}
