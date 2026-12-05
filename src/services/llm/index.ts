import type { LlmModelInfo, LlmRequest, LlmService } from '../../lib/plugin-api'
import { loadSettings } from '../settings'
import type { Settings } from '../settings'
import { applyContext } from './context'
import { llmError, toLlmError } from './errors'
import { toModelInfo } from './models'
import type { LlmModelConfig } from './models'
import { readDelta, toOpenAiBody } from './openai'
import { readShijiangReply, toShijiangCall } from './shijiang'
import { createTransport } from './transport'
import type { LlmTransport } from './transport'

export interface LlmServiceDeps {
  loadSettings?: () => Promise<Settings>
  transport?: LlmTransport
  newId?: () => string
  /** 「测试连接」用：用户正要在配置阶段验证地址与 Key，不该被总开关挡住 */
  ignorePluginGate?: boolean
}

/** `req.modelId` 优先，其次使用中的那条；找不到就当配置坏了 */
function pickModel(settings: Settings, modelId: string | undefined): LlmModelConfig {
  const wanted = modelId ?? settings.llm.activeId
  const model = settings.llm.models.find((item) => item.id === wanted)
  if (!model) throw llmError('config', '还没有可用的模型，请到设置里添加')
  return model
}

export function createLlmService(deps: LlmServiceDeps = {}): LlmService {
  const load = deps.loadSettings ?? loadSettings
  const transport = deps.transport ?? createTransport()
  const newId = deps.newId ?? (() => crypto.randomUUID())

  async function loadAllowed(): Promise<Settings> {
    const settings = await load()
    if (!settings.llm.allowPlugins && !deps.ignorePluginGate) {
      throw llmError('config', '用户关闭了插件调用模型')
    }
    return settings
  }

  async function* chat(req: LlmRequest): AsyncIterable<string> {
    const settings = await loadAllowed()
    if (!Array.isArray(req.messages) || req.messages.length === 0) {
      throw llmError('config', 'messages 不能为空')
    }
    const model = pickModel(settings, req.modelId)

    try {
      if (model.type === 'shijiang') {
        // 诗酱不认历史、温度、思考等级：这些参数直接丢掉，不报错
        const call = toShijiangCall(req)
        const stream = transport.stream({
          id: newId(),
          modelId: model.id,
          endpoint: call.endpoint,
          body: { ...call.body },
        })
        for await (const data of stream) {
          const text = readShijiangReply(data)
          if (text !== null) yield text
        }
        return
      }

      const body = toOpenAiBody(
        { ...req, messages: applyContext(req.messages, req.contextMessages) },
        model
      )
      for await (const data of transport.stream({
        id: newId(),
        modelId: model.id,
        endpoint: 'chat_completions',
        body,
      })) {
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
    async listModels(): Promise<LlmModelInfo[]> {
      const settings = await loadAllowed()
      return settings.llm.models.map((model) => toModelInfo(model, settings.llm.activeId))
    },
  }
}
