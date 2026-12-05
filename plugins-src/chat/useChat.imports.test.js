import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as chatCore from './chat-core.js'

// useChat.js 漏 import 的符号会被 rolldown 当成全局变量静默打包，
// 运行时才炸（曾因此发图必 ReferenceError）。这里静态守一道。
describe('useChat 的 chat-core 依赖完整性', () => {
  it('引用到的每个 chat-core 导出都必须被显式 import', () => {
    const source = readFileSync(new URL('./useChat.js', import.meta.url), 'utf8')
    const imported = new Set(
      [...source.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/chat-core\.js'/g)].flatMap((m) =>
        m[1].split(',').flatMap((part) => {
          const names = part.trim().split(/\s+as\s+/)
          return names.filter(Boolean)
        })
      )
    )
    const missing = Object.keys(chatCore).filter(
      (name) => new RegExp(`\\b${name}\\b`).test(source) && !imported.has(name)
    )
    expect(missing).toEqual([])
  })
})
