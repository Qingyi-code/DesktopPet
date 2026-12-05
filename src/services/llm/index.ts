import type { LlmRequest, LlmService } from '../../lib/plugin-api'
import { loadSettings } from '../settings'
import { llmError, toLlmError } from './errors'
import { readDelta, toOpenAiBody } from './openai'
import type { LlmConfig } from './openai'
import { createTransport } from './transport'
import type { LlmTransport } from './transport'

export type { LlmConfig } from './openai'

export interface LlmServiceDeps {
  loadConfig?: () => Promise<LlmConfig>
  transport?: LlmTransport
  newId?: () => string
  /** 「测试连接」用：用户正要在配置阶段验证地址与 Key，不该被总开关挡住 */
  ignorePluginGate?: boolean
}

/** 配置来自设置文件；Key 不在这里，Rust 自己在发请求时读 */
async function loadConfigFromSettings(): Promise<LlmConfig> {
  const settings = await loadSettings()
  return settings.llm
}

export function createLlmService(deps: LlmServiceDeps = {}): LlmService {
  const loadConfig = deps.loadConfig ?? loadConfigFromSettings
  const transport = deps.transport ?? createTransport()
  const newId = deps.newId ?? (() => crypto.randomUUID())

  async function* chat(req: LlmRequest): AsyncIterable<string> {
    const config = await loadConfig()
    if (!config.allowPlugins && !deps.ignorePluginGate) {
      throw llmError('config', '用户关闭了插件调用模型')
    }
    if (!Array.isArray(req.messages) || req.messages.length === 0) {
      throw llmError('config', 'messages 不能为空')
    }

    const call = {
      id: newId(),
      body: toOpenAiBody(req, config),
    }

    try {
      for await (const data of transport.stream(call)) {
        const text = readDelta(data)
        if (text !== null) yield text
      }
    } catch (err) {
      // 统一成带 code 的形状：插件只需要认 code
      throw toLlmError(err)
    }
  }

  return {
    chat,
    async complete(req: LlmRequest): Promise<string> {
      let text = ''
      for await (const piece of chat(req)) text += piece
      return text
    },
  }
}
