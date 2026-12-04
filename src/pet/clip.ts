export interface AnimationClip {
  play(): void
  stop(): void
  onEnd(cb: () => void): () => void
  preload(): Promise<boolean>
  readonly durationMs: number | null
}

export type ClipSource =
  | { kind: 'gif'; src: string }
  | { kind: 'placeholder' }

export function resolveClipSource(
  clipName: string,
  available: ReadonlyMap<string, string>
): ClipSource {
  const src = available.get(clipName)
  return src ? { kind: 'gif', src } : { kind: 'placeholder' }
}

function validDuration(value?: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

/** GIF 不会通知结束；只操作调用方给的 img，不自己建 DOM，测试里可以完全不传 */
export function createGifClip(
  src: string,
  durationMs?: number,
  img?: HTMLImageElement
): AnimationClip {
  const ms = validDuration(durationMs)
  const ended = new Set<() => void>()
  let timer: ReturnType<typeof setTimeout> | null = null

  const fire = (): void => {
    timer = null
    for (const cb of [...ended]) cb()
  }

  return {
    get durationMs() {
      return ms
    },

    play() {
      if (timer !== null) clearTimeout(timer)
      timer = null
      if (img) img.src = src
      if (ms !== null) timer = setTimeout(fire, ms)
    },

    stop() {
      if (timer !== null) clearTimeout(timer)
      timer = null
    },

    onEnd(cb) {
      ended.add(cb)
      return () => {
        ended.delete(cb)
      }
    },

    async preload() {
      if (!img) return true
      return await new Promise<boolean>((resolve) => {
        let done = false
        const finish = (ok: boolean): void => {
          if (done) return
          done = true
          clearTimeout(limit)
          img.removeEventListener('load', onLoad)
          img.removeEventListener('error', onError)
          resolve(ok)
        }
        const onLoad = (): void => finish(true)
        const onError = (): void => finish(false)
        const limit = setTimeout(() => finish(false), 5000)
        img.addEventListener('load', onLoad)
        img.addEventListener('error', onError)
        img.src = src
        if (img.complete && img.naturalWidth > 0) finish(true)
      })
    },
  }
}

/** 素材缺失时的呼吸占位：没有 durationMs，永远不会触发 onEnd */
export function createPlaceholderClip(label: string, host?: HTMLElement): AnimationClip {
  const ended = new Set<() => void>()
  let node: HTMLDivElement | null = null

  const ensureNode = (): HTMLDivElement | null => {
    if (!host || typeof document === 'undefined') return null
    if (!node) {
      node = document.createElement('div')
      node.className = 'dp-pet-placeholder'
      node.textContent = label
      host.appendChild(node)
    }
    return node
  }

  return {
    durationMs: null,

    play() {
      ensureNode()
    },

    stop() {
      node?.remove()
      node = null
    },

    onEnd(cb) {
      ended.add(cb)
      return () => {
        ended.delete(cb)
      }
    },

    async preload() {
      return true
    },
  }
}
