import type { LlmError, LlmRequest } from '../../lib/plugin-api'
import { llmError } from './errors'

/** 设置里那一组字段，适配器只认这些 */
export interface LlmConfig {
  baseUrl: string
  model: string
  temperature: number
  maxTokens: number
  allowPlugins: boolean
}

const CHAT_SUFFIX = '/chat/completions'

/**
 * 设置里可能写成 `…/v1`、`…/v1/` 甚至已经写全：
 * 尾部斜杠一律吃掉，已经带后缀就不重复拼。
 */
export function chatUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '')
  return trimmed.endsWith(CHAT_SUFFIX) ? trimmed : `${trimmed}${CHAT_SUFFIX}`
}

export function toOpenAiBody(req: LlmRequest, config: LlmConfig): Record<string, unknown> {
  return {
    model: req.model ?? config.model,
    messages: req.messages.map((message) => ({ role: message.role, content: message.content })),
    stream: true,
    temperature: req.temperature ?? config.temperature,
    max_tokens: req.maxTokens ?? config.maxTokens,
  }
}

/**
 * 一条 SSE 载荷 → 增量文本。`[DONE]`、首包的 role、坏 JSON 都返回 null：
 * 流里出现一包解析不了的数据不该把整段对话打死。
 */
export function readDelta(data: string): string | null {
  if (data.trim() === '[DONE]') return null
  try {
    const parsed = JSON.parse(data) as { choices?: { delta?: { content?: unknown } }[] }
    const content = parsed.choices?.[0]?.delta?.content
    return typeof content === 'string' ? content : null
  } catch {
    return null
  }
}

export function mapFailure(kind: string, status: number | null, message: string): LlmError {
  if (kind === 'no-key' || kind === 'invalid-url') return llmError('config', message)
  if (kind === 'network') return llmError('network', message)
  if (kind === 'http' && status !== null) {
    const detail = `HTTP ${status}：${message}`
    if (status === 401 || status === 403) return llmError('auth', detail, status)
    if (status === 429) return llmError('rate-limit', detail, status)
    return llmError('server', detail, status)
  }
  return llmError('server', message, status ?? undefined)
}
