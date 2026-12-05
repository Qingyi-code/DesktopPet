import type { LlmError, LlmErrorCode } from '../../lib/plugin-api'

/** 错误统一带 `code`：插件按 code 分支，不依赖消息文本 */
export function llmError(code: LlmErrorCode, message: string, status?: number): LlmError {
  const err = new Error(message) as LlmError
  err.code = code
  if (status !== undefined) err.status = status
  return err
}

export function isLlmError(err: unknown): err is LlmError {
  return err instanceof Error && typeof (err as Partial<LlmError>).code === 'string'
}

export function toLlmError(err: unknown): LlmError {
  if (isLlmError(err)) return err
  if (err instanceof Error) return llmError('server', err.message)
  return llmError('server', String(err))
}
