import { describe, it, expect } from 'vitest'
import { llmError, toLlmError } from '../../../src/services/llm/errors'

describe('llmError', () => {
  it('是 Error，带 code 与 status', () => {
    const err = llmError('auth', '失败', 401)
    expect(err).toBeInstanceOf(Error)
    expect(err.code).toBe('auth')
    expect(err.status).toBe(401)
  })
})

describe('toLlmError', () => {
  it('已是 LlmError 时原样返回', () => {
    const err = llmError('config', 'x')
    expect(toLlmError(err)).toBe(err)
  })

  it('普通错误包成 server', () => {
    const wrapped = toLlmError(new Error('boom'))
    expect(wrapped.code).toBe('server')
    expect(wrapped.message).toBe('boom')
  })

  it('非错误值也能包', () => {
    expect(toLlmError('oops').message).toBe('oops')
  })
})
