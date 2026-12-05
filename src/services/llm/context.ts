import type { LlmMessage } from '../../lib/plugin-api'

/** 限制条数上下界：设置里正常只会传 0–40，人手改文件才可能传别的 */
const MIN_LIMIT = 0
const MAX_LIMIT = 100

/**
 * 保留最近 `limit` 条非 system 历史，加上全部 system 消息。
 * `limit` 缺省或不是有限数字时原样返回；裁剪后不能以 assistant 开头，
 * 否则接口侧会把没有提问的回复当成一轮对话。
 */
export function applyContext(messages: LlmMessage[], limit: number | undefined): LlmMessage[] {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) return messages
  const keep = Math.min(MAX_LIMIT, Math.max(MIN_LIMIT, Math.floor(limit)))
  const nonSystemIndexes: number[] = []
  messages.forEach((message, index) => {
    if (message.role !== 'system') nonSystemIndexes.push(index)
  })
  const start =
    nonSystemIndexes.length <= keep
      ? 0
      : nonSystemIndexes[nonSystemIndexes.length - keep - 1]
  const head = messages.slice(0, start).filter((message) => message.role === 'system')
  const trimmed = [...head, ...messages.slice(start)]
  const firstNonSystem = trimmed.findIndex((message) => message.role !== 'system')
  if (firstNonSystem === -1) return trimmed
  let cursor = firstNonSystem
  while (cursor < trimmed.length && trimmed[cursor].role === 'assistant') cursor += 1
  return [...trimmed.slice(0, firstNonSystem), ...trimmed.slice(cursor)]
}
