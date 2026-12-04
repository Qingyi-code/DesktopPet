import type { AnimationClip } from './clip'
import { canTransition, resolveTrigger } from './state-machine'
import type { PetStateConfig } from './state-machine'

/**
 * 状态机与播放器都是纯逻辑：`send` 走配置里写明的宿主事件规则，
 * `request` 才做优先级判定（插件点名状态时不能靠规则绕过限制）。
 */
export class PetAnimator {
  private currentId: string | null = null
  private currentClip: AnimationClip | null = null
  private offEnd: (() => void) | null = null
  private endTimer: ReturnType<typeof setTimeout> | null = null
  private warningCount = 0

  constructor(
    private readonly config: PetStateConfig,
    private readonly clips: ReadonlyMap<string, AnimationClip>,
    private readonly onStateChange: (id: string) => void
  ) {}

  get warnings(): number {
    return this.warningCount
  }

  start(): void {
    this.play(this.config.initial)
  }

  send(trigger: string): void {
    const next = resolveTrigger(this.config, this.currentId ?? '', trigger)
    if (next) this.play(next)
  }

  request(stateId: string): void {
    const next = this.config.states[stateId]
    if (!next) {
      this.warningCount += 1
      return
    }
    const current = this.currentId ? this.config.states[this.currentId] : undefined
    if (current && !canTransition(current, next)) return
    this.play(stateId)
  }

  play(stateId: string): void {
    const state = this.config.states[stateId]
    if (!state) {
      this.warningCount += 1
      if (stateId !== this.config.initial && this.config.states[this.config.initial]) {
        this.play(this.config.initial)
      }
      return
    }

    const clip = this.clips.get(state.clip) ?? this.clips.get(stateId)
    if (!clip) {
      this.warningCount += 1
      if (stateId !== this.config.initial && this.config.states[this.config.initial]) {
        this.play(this.config.initial)
      }
      return
    }

    this.offEnd?.()
    this.offEnd = null
    if (this.endTimer !== null) clearTimeout(this.endTimer)
    this.endTimer = null
    this.currentClip?.stop()
    this.currentClip = clip
    this.currentId = stateId

    if (!state.loop) {
      const next = state.next ?? this.config.initial
      if (clip.durationMs !== null) {
        this.offEnd = clip.onEnd(() => {
          if (this.currentClip === clip) this.play(next)
        })
      } else if (state.durationMs !== undefined) {
        // 占位 clip 没有 durationMs；非循环状态仍必须能被状态配置的时长结束
        this.endTimer = setTimeout(() => {
          this.endTimer = null
          if (this.currentClip === clip && this.currentId === stateId) this.play(next)
        }, state.durationMs)
      }
    }
    clip.play()
    this.onStateChange(stateId)
  }

  stop(): void {
    this.offEnd?.()
    this.offEnd = null
    if (this.endTimer !== null) clearTimeout(this.endTimer)
    this.endTimer = null
    this.currentClip?.stop()
    this.currentClip = null
  }
}
