import type { LlmModelInfo, LlmModelType, LlmThinking } from '../../lib/plugin-api'

export interface OpenAiModelConfig {
  id: string
  name: string
  type: 'openai'
  baseUrl: string
  model: string
  temperature: number
  maxTokens: number
}

export interface ShijiangModelConfig {
  id: string
  name: string
  type: 'shijiang'
  baseUrl: string
}

export type LlmModelConfig = OpenAiModelConfig | ShijiangModelConfig

export const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1'
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini'
export const DEFAULT_OPENAI_TEMPERATURE = 0.7
export const DEFAULT_OPENAI_MAX_TOKENS = 1024
export const DEFAULT_SHJIANG_BASE_URL = 'http://127.0.0.1:7863'
export const THINKING_LEVELS: LlmThinking[] = ['off', 'low', 'medium', 'high']
export const CONTEXT_OPTIONS = [0, 5, 10, 20, 40] as const
export const DEFAULT_CONTEXT_MESSAGES = 40

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 数值字段缺失、非数字或越界都回到可用的值：设置文件是人手可改的 */
function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export function createModel(type: LlmModelType, id: string, name?: string): LlmModelConfig {
  if (type === 'shijiang') {
    return { id, name: name ?? '诗酱', type: 'shijiang', baseUrl: DEFAULT_SHJIANG_BASE_URL }
  }
  return {
    id,
    name: name ?? 'OpenAI',
    type: 'openai',
    baseUrl: DEFAULT_OPENAI_BASE_URL,
    model: DEFAULT_OPENAI_MODEL,
    temperature: DEFAULT_OPENAI_TEMPERATURE,
    maxTokens: DEFAULT_OPENAI_MAX_TOKENS,
  }
}

function normalizeModel(item: unknown): LlmModelConfig | null {
  if (!isRecord(item)) return null
  const id = nonEmptyString(item.id)
  if (!id) return null
  const type: LlmModelType = item.type === 'shijiang' ? 'shijiang' : 'openai'
  const name = nonEmptyString(item.name) ?? '未命名模型'
  const baseUrl =
    nonEmptyString(item.baseUrl) ??
    (type === 'shijiang' ? DEFAULT_SHJIANG_BASE_URL : DEFAULT_OPENAI_BASE_URL)
  if (type === 'shijiang') return { id, name, type, baseUrl }
  return {
    id,
    name,
    type,
    baseUrl,
    model: nonEmptyString(item.model) ?? DEFAULT_OPENAI_MODEL,
    temperature: clampNumber(item.temperature, 0, 2, DEFAULT_OPENAI_TEMPERATURE),
    maxTokens: clampNumber(item.maxTokens, 1, 32000, DEFAULT_OPENAI_MAX_TOKENS),
  }
}

function legacyModel(legacy: Record<string, unknown> | null | undefined): LlmModelConfig {
  const baseUrl = nonEmptyString(legacy?.baseUrl) ?? DEFAULT_OPENAI_BASE_URL
  const model = nonEmptyString(legacy?.model) ?? DEFAULT_OPENAI_MODEL
  return {
    id: 'default',
    name: 'OpenAI',
    type: 'openai',
    baseUrl,
    model,
    temperature: clampNumber(
      legacy?.temperature,
      0,
      2,
      DEFAULT_OPENAI_TEMPERATURE
    ),
    maxTokens: clampNumber(legacy?.maxTokens, 1, 32000, DEFAULT_OPENAI_MAX_TOKENS),
  }
}

/**
 * `raw` 是数组就逐项清洗（显式空数组保持为空）；不是数组说明是旧版单组配置，
 * 用 `legacy` 里的旧字段拼出 `default` 模型。
 */
export function normalizeLlmModels(
  raw: unknown,
  legacy: Record<string, unknown> | null = null
): LlmModelConfig[] {
  if (!Array.isArray(raw)) return [legacyModel(legacy)]
  const models: LlmModelConfig[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    const model = normalizeModel(item)
    if (!model || seen.has(model.id)) continue
    seen.add(model.id)
    models.push(model)
  }
  return models
}

export function normalizeActiveId(raw: unknown, models: LlmModelConfig[]): string | null {
  if (models.length === 0) return null
  if (typeof raw === 'string' && models.some((model) => model.id === raw)) return raw
  return models[0].id
}

export function supportedThinking(type: LlmModelType): LlmThinking[] {
  return type === 'openai' ? [...THINKING_LEVELS] : []
}

export function toModelInfo(model: LlmModelConfig, activeId: string | null): LlmModelInfo {
  return {
    id: model.id,
    name: model.name,
    type: model.type,
    active: model.id === activeId,
    capabilities: {
      streaming: model.type === 'openai',
      context: model.type === 'openai',
      images: true,
      thinking: supportedThinking(model.type),
    },
  }
}

export function normalizeThinking(value: unknown, supported: LlmThinking[]): LlmThinking {
  if (supported.length === 0) return 'off'
  if (typeof value === 'string' && (supported as string[]).includes(value)) {
    return value as LlmThinking
  }
  return supported[0]
}

export function normalizeContextMessages(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_CONTEXT_MESSAGES
  const clamped = Math.min(
    CONTEXT_OPTIONS[CONTEXT_OPTIONS.length - 1],
    Math.max(CONTEXT_OPTIONS[0], value)
  )
  let best: number = CONTEXT_OPTIONS[0]
  for (const option of CONTEXT_OPTIONS) {
    if (Math.abs(option - clamped) < Math.abs(best - clamped)) best = option
  }
  return best
}
