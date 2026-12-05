import type { LlmContentPart, LlmRequest } from '../../lib/plugin-api'
import { llmError } from './errors'

export interface ShijiangCall {
  endpoint: 'chat' | 'chat_image'
  body: { message: string; image?: string }
}

function splitContent(content: string | LlmContentPart[]): { text: string; image: string | null } {
  if (typeof content === 'string') return { text: content, image: null }
  const texts: string[] = []
  let image: string | null = null
  for (const part of content) {
    if (part.type === 'text') {
      texts.push(part.text)
    } else if (!image && part.image_url.url.startsWith('data:image/')) {
      // 诗酱只收一张 data URL；远程地址它拿不到，忽略
      image = part.image_url.url
    }
  }
  return { text: texts.join('\n'), image }
}

/**
 * 诗酱是一问一答的整包接口：只发最后一条 user，历史与人设都不发。
 * 不支持的参数（温度、思考等级、上下文条数）直接忽略，不报错。
 */
export function toShijiangCall(req: LlmRequest): ShijiangCall {
  let last: LlmRequest['messages'][number] | null = null
  for (let i = req.messages.length - 1; i >= 0; i -= 1) {
    if (req.messages[i].role === 'user') {
      last = req.messages[i]
      break
    }
  }
  if (!last) throw llmError('config', '诗酱需要一条用户消息')
  const { text, image } = splitContent(last.content)
  const message = text.trim()
  if (!message && !image) throw llmError('config', '诗酱需要一条用户消息')
  if (image) return { endpoint: 'chat_image', body: { message, image } }
  return { endpoint: 'chat', body: { message } }
}

/** 整包返回 `{ reply, media }`；`media` 丢弃，只留文字 */
export function readShijiangReply(data: string): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(data)
  } catch {
    throw llmError('server', '诗酱返回的不是 JSON')
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw llmError('server', '诗酱返回的不是 JSON 对象')
  }
  const reply = (parsed as Record<string, unknown>).reply
  if (reply === undefined) return null
  if (typeof reply !== 'string') throw llmError('server', '诗酱返回的 reply 不是文本')
  const trimmed = reply.trim()
  return trimmed ? trimmed : null
}
