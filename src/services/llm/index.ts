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
      const pump = async function* (payload: Record<string, unknown>): AsyncIterable<string> {
        for await (const data of transport.stream({
          id: newId(),
          modelId: model.id,
          endpoint: 'chat_completions',
          body: payload,
        })) {
          const text = readDelta(data)
          if (text !== null) yield text
        }
      }

      let sawText = false
      try {
        for await (const text of pump(body)) {
          sawText = true
          yield text
        }
      } catch (err) {
        const failure = toLlmError(err)
        // 思考等级是按模型能力给的，但「OpenAI 兼容」各家支持的字段并不一致：
        // 服务端明确说不认 reasoning_effort 时去掉它再发一次，别让用户每轮都撞 400
        if (
          !sawText &&
          body.reasoning_effort !== undefined &&
          /reasoning_effort/i.test(failure.message)
        ) {
          const retry = { ...body }
          delete retry.reasoning_effort
          for await (const text of pump(retry)) yield text
          return
        }
        throw failure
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
