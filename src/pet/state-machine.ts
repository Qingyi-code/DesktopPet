export interface PetStateDef {
  clip: string
  loop: boolean
  priority: number
  interruptible: boolean
  next?: string
  durationMs?: number
}

export interface PetStateConfig {
  initial: string
  states: Record<string, PetStateDef>
  rules: Array<{ from: string; trigger: string; to: string }>
  idleRotate?: { everyMs: [number, number]; sequence: string[] }
}

export interface ParseResult {
  config: PetStateConfig
  warnings: string[]
}

export const FALLBACK_CONFIG: PetStateConfig = {
  initial: 'idle',
  states: {
    idle: { clip: 'idle', loop: true, priority: 0, interruptible: true },
  },
  rules: [],
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fallback(warnings: string[], reason: string): ParseResult {
  return { config: structuredClone(FALLBACK_CONFIG), warnings: [...warnings, reason] }
}

function clampPriority(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.min(3, Math.max(0, Math.trunc(n)))
}

function positiveMs(value: unknown): number | undefined {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : undefined
}

function normalizeState(
  id: string,
  raw: unknown,
  warnings: string[]
): PetStateDef | null {
  if (!isRecord(raw) || typeof raw.clip !== 'string' || raw.clip.trim() === '') {
    warnings.push(`状态 ${id} 缺少 clip，已忽略`)
    return null
  }

  const durationMs = positiveMs(raw.durationMs)
  let loop = raw.loop === true
  if (!loop && durationMs === undefined) {
    // GIF 不会通知播放结束，没有时长就只能循环，否则会永远停在最后一帧
    loop = true
    warnings.push(`状态 ${id} 是 loop:false 但缺 durationMs，已按循环处理`)
  }

  const state: PetStateDef = {
    clip: raw.clip,
    loop,
    priority: clampPriority(raw.priority),
    interruptible: typeof raw.interruptible === 'boolean' ? raw.interruptible : true,
  }
  if (durationMs !== undefined) state.durationMs = durationMs
  if (typeof raw.next === 'string' && raw.next.trim() !== '') state.next = raw.next
  return state
}

function normalizeRules(
  raw: unknown,
  states: Record<string, PetStateDef>
): PetStateConfig['rules'] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(isRecord)
    .map((rule) => ({ from: rule.from, trigger: rule.trigger, to: rule.to }))
    .filter(
      (rule): rule is { from: string; trigger: string; to: string } =>
        typeof rule.from === 'string' &&
        typeof rule.trigger === 'string' &&
        typeof rule.trigger !== '' &&
        typeof rule.to === 'string' &&
        rule.from in states &&
        rule.to in states
    )
}

function normalizeIdleRotate(
  raw: unknown,
  states: Record<string, PetStateDef>
): PetStateConfig['idleRotate'] {
  if (!isRecord(raw) || !Array.isArray(raw.everyMs) || raw.everyMs.length !== 2) return undefined
  const [a, b] = raw.everyMs.map(positiveMs)
  if (a === undefined || b === undefined) return undefined
  const sequence = Array.isArray(raw.sequence)
    ? raw.sequence.filter((id): id is string => typeof id === 'string' && id in states)
    : []
  if (sequence.length === 0) return undefined
  return { everyMs: [Math.min(a, b), Math.max(a, b)], sequence }
}

/** 配置是内置资源：坏文件一律回落单 idle，绝不让宠物窗口白屏 */
export function parseStateConfig(raw: unknown): ParseResult {
  const warnings: string[] = []
  let parsed = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return fallback(warnings, '状态配置不是合法 JSON')
    }
  }
  if (!isRecord(parsed) || typeof parsed.initial !== 'string' || !isRecord(parsed.states)) {
    return fallback(warnings, '状态配置结构不合法')
  }

  const states: Record<string, PetStateDef> = {}
  for (const [id, rawState] of Object.entries(parsed.states)) {
    const state = normalizeState(id, rawState, warnings)
    if (state) states[id] = state
  }
  if (Object.keys(states).length === 0) return fallback(warnings, '状态配置没有可用状态')

  for (const [id, state] of Object.entries(states)) {
    if (state.next !== undefined && !(state.next in states)) {
      warnings.push(`状态 ${id} 的 next 指向不存在的 ${state.next}，已删除`)
      delete state.next
    }
  }

  let initial = parsed.initial
  if (!(initial in states)) {
    initial = Object.keys(states)[0]
    warnings.push(`initial 指向不存在的状态，已回落到 ${initial}`)
  }

  return {
    config: {
      initial,
      states,
      rules: normalizeRules(parsed.rules, states),
      idleRotate: normalizeIdleRotate(parsed.idleRotate, states),
    },
    warnings,
  }
}

/** 规格 §8.2：高优先级直接切；同优先级只看当前能否被打断；低优先级丢弃 */
export function canTransition(current: PetStateDef, next: PetStateDef): boolean {
  if (next.priority > current.priority) return true
  if (next.priority === current.priority) return current.interruptible
  return false
}

export function resolveTrigger(
  config: PetStateConfig,
  currentId: string,
  trigger: string
): string | null {
  const hit = config.rules.find((rule) => rule.from === currentId && rule.trigger === trigger)
  return hit?.to ?? null
}
