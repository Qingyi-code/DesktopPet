import type { LlmModelType } from '../../lib/plugin-api'
import {
  DEFAULT_OPENAI_MAX_TOKENS,
  DEFAULT_OPENAI_MODEL,
  DEFAULT_OPENAI_TEMPERATURE,
  createModel,
  normalizeActiveId,
  normalizeLlmModels,
} from '../../services/llm/models'
import type { LlmModelConfig } from '../../services/llm/models'

/**
 * 编辑浮层里的一份草稿：两种类型共用一套字段，切换类型时不必丢输入。
 * 诗酱用不到的 `model` / `temperature` / `maxTokens` 只是占位。
 */
export interface ModelDraft {
  id: string
  name: string
  type: LlmModelType
  baseUrl: string
  model: string
  temperature: number
  maxTokens: number
}

export function draftOf(model: LlmModelConfig): ModelDraft {
  if (model.type === 'shijiang') {
    return {
      id: model.id,
      name: model.name,
      type: 'shijiang',
      baseUrl: model.baseUrl,
      model: DEFAULT_OPENAI_MODEL,
      temperature: DEFAULT_OPENAI_TEMPERATURE,
      maxTokens: DEFAULT_OPENAI_MAX_TOKENS,
    }
  }
  return {
    id: model.id,
    name: model.name,
    type: 'openai',
    baseUrl: model.baseUrl,
    model: model.model,
    temperature: model.temperature,
    maxTokens: model.maxTokens,
  }
}

export function createDraft(type: LlmModelType, id: string): ModelDraft {
  return draftOf(createModel(type, id))
}

/** 换类型等于换了一套默认值，但名字是用户起的，保留 */
export function withType(draft: ModelDraft, type: LlmModelType): ModelDraft {
  if (draft.type === type) return draft
  return { ...draftOf(createModel(type, draft.id, draft.name)), id: draft.id, name: draft.name }
}

export function validateDraft(draft: ModelDraft): string | null {
  if (!draft.name.trim()) return '请填一个名字'
  if (!/^https?:\/\//.test(draft.baseUrl.trim())) return '接口地址要以 http 或 https 开头'
  if (draft.type === 'openai' && !draft.model.trim()) return '请填模型名'
  return null
}

/** 交给 `normalizeLlmModels` 收口：夹数值、按类型丢字段都只有一份实现 */
export function draftToModel(draft: ModelDraft): LlmModelConfig {
  const [model] = normalizeLlmModels([draft], null)
  return model ?? createModel(draft.type, draft.id)
}

export function upsertModel(
  models: LlmModelConfig[],
  model: LlmModelConfig
): LlmModelConfig[] {
  const index = models.findIndex((item) => item.id === model.id)
  if (index === -1) return [...models, model]
  const next = [...models]
  next[index] = model
  return next
}

export function removeModel(models: LlmModelConfig[], id: string): LlmModelConfig[] {
  return models.filter((model) => model.id !== id)
}

export function nextActiveId(models: LlmModelConfig[], activeId: string | null): string | null {
  return normalizeActiveId(activeId, models)
}

/**
 * 密钥按模型 id 存，换类型不会换 id：把 OpenAI Key 留成诗酱访问码，
 * 轻则 401，重则把用户的 Key 发到诗酱服务地址。换类型一律要求重填。
 */
export function shouldClearKey(
  previous: LlmModelConfig | null,
  next: LlmModelConfig,
  clearKey: boolean
): boolean {
  if (clearKey) return true
  return previous !== null && previous.type !== next.type
}
