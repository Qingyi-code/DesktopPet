import { describe, expect, it } from 'vitest'
import type { PluginManifest } from './plugin-registry'

/** 只读顶层 docs/*.md：docs/superpowers 下的计划与设计稿不该受这条规则约束 */
const docs = import.meta.glob('../../docs/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

/** 只要 key，不执行模块：src/main.ts 之类被 eager 导入会真的跑起来 */
const repoFiles = import.meta.glob('../../{src,plugins,docs,examples}/**/*')

/** 相对说明符会被 Vite 规范化（`../../src/lib/x` → `../lib/x`），统一成绝对 URL 再比 */
function hrefOf(relativePath: string): string {
  return new URL(relativePath, import.meta.url).href
}

const repoHrefs = new Set(Object.keys(repoFiles).map(hrefOf))

const manifests = import.meta.glob('../../plugins/*/manifest.json', {
  eager: true,
  import: 'default',
}) as Record<string, PluginManifest>

const apiSource = import.meta.glob('../lib/plugin-api.ts', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

const allDocs = Object.values(docs).join('\n')
const pluginIds = new Set(Object.values(manifests).map((m) => m.id))

/** 注释里写的"将来会有 audio/llm"不算存在，只看声明 */
const apiCode = Object.values(apiSource)[0]
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/.*$/gm, '')

const FORBIDDEN = ['@dp/plugin-api', 'defineVueCard', 'Application Support/DesktopPet']

describe('插件文档必须与代码一致', () => {
  it('ctx 与 services 只提真实存在的成员', () => {
    const missing: string[] = []
    for (const [path, text] of Object.entries(docs)) {
      // 前瞻匹配：`ctx.services.audio` 要同时验 `services` 和 `audio`，普通全局匹配会跳过后者
      for (const m of text.matchAll(/(?=\b(?:ctx|services)\.([A-Za-z_][A-Za-z0-9_]*))/g)) {
        if (!new RegExp(`\\b${m[1]}\\b`).test(apiCode)) missing.push(`${path}: ${m[1]}`)
      }
    }
    expect([...new Set(missing)]).toEqual([])
  })

  it('安装路径按 identifier 写，没有过时说法', () => {
    expect(allDocs).toContain('Application Support/com.qingyi.desktoppet/plugins')
    for (const word of FORBIDDEN) expect(allDocs).not.toContain(word)
  })

  it('提到的 com.desktoppet.* 插件都真的存在，且三个示例都被提到', () => {
    for (const m of allDocs.matchAll(/com\.desktoppet\.[a-z]+/g)) {
      expect(pluginIds.has(m[0]), `文档提到不存在的插件 ${m[0]}`).toBe(true)
    }
    for (const id of pluginIds) expect(allDocs).toContain(id)
  })

  it('引用的仓库内文件路径都存在', () => {
    const missing: string[] = []
    for (const [path, text] of Object.entries(docs)) {
      for (const m of text.matchAll(/`((?:src|plugins|docs|examples)\/[A-Za-z0-9_./-]+)`/g)) {
        const href = hrefOf(`../../${m[1]}`)
        const exists = m[1].endsWith('/')
          ? [...repoHrefs].some((file) => file.startsWith(href))
          : repoHrefs.has(href)
        if (!exists) missing.push(`${path}: ${m[1]}`)
      }
    }
    expect(missing).toEqual([])
  })
})
