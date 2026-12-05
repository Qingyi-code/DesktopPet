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
 * 但服务端在流里发 `{"error":…}` 是明确失败，必须抛出来——否则调用方会
 * 把「被截断的回答」当成「说完了」。
 */
export function readDelta(data: string): string | null {
  if (data.trim() === '[DONE]') return null
  let parsed: {
    choices?: { delta?: { content?: unknown } }[]
    error?: { message?: unknown }
  }
  try {
    parsed = JSON.parse(data) as typeof parsed
  } catch {
    return null
  }
  if (parsed.error) {
    const message =
      typeof parsed.error.message === 'string' ? parsed.error.message : '模型服务返回错误'
    throw llmError('server', message)
  }
  const content = parsed.choices?.[0]?.delta?.content
  return typeof content === 'string' ? content : null
}

export function mapFailure(kind: string, status: number | null, message: string): LlmError {
  if (
    kind === 'no-key' ||
    kind === 'no-config' ||
    kind === 'disabled' ||
    kind === 'invalid-url'
  ) {
    return llmError('config', message)
  }
  if (kind === 'network') return llmError('network', message)
  if (kind === 'http' && status !== null) {
    const detail = `HTTP ${status}：${message}`
    if (status === 401 || status === 403) return llmError('auth', detail, status)
    if (status === 429) return llmError('rate-limit', detail, status)
    return llmError('server', detail, status)
  }
  return llmError('server', message, status ?? undefined)
}
