import { describe, expect, it } from 'vitest'
import type { PluginManifest } from '../../src/services/plugin-registry'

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

const apiSource = import.meta.glob('../../src/lib/plugin-api.ts', {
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

function interfaceBlock(name: string): string {
  const match = apiCode.match(new RegExp(`export interface ${name} \\{[\\s\\S]*?\\n\\}`))
  if (!match) throw new Error(`plugin-api.ts 里没有 interface ${name}`)
  return match[0]
}

/** 只看两格缩进那一层，`services: PluginServices & { … }` 的内联成员另算 */
function membersIn(block: string): Set<string> {
  const members = new Set<string>()
  for (const m of block.matchAll(/^\s{2}(?:readonly\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*[?:(]/gm)) {
    members.add(m[1])
  }
  return members
}

function inlineMembers(block: string, field: string): string[] {
  const inline = block.match(new RegExp(`${field}: PluginServices & \\{([^}]*)\\}`))
  return inline ? [...inline[1].matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*:/g)].map((m) => m[1]) : []
}

const pluginCtx = membersIn(interfaceBlock('PluginContext'))
const cardCtx = membersIn(interfaceBlock('CardContext'))
const sharedServices = membersIn(interfaceBlock('PluginServices'))
const pluginServices = new Set([
  ...sharedServices,
  ...inlineMembers(interfaceBlock('PluginContext'), 'services'),
])
const cardServices = new Set([
  ...sharedServices,
  ...inlineMembers(interfaceBlock('CardContext'), 'services'),
])
const anyServices = new Set([...pluginServices, ...cardServices])

/** `ctx.` 是插件级上下文，`card.` 是卡片级；光秃秃的 `services.` 分不清，按并集放行 */
function unknownMembers(path: string, text: string): string[] {
  const bad: string[] = []
  const check = (member: string, allowed: Set<string>): void => {
    if (!allowed.has(member)) bad.push(`${path}: ${member}`)
  }

  for (const m of text.matchAll(/(?=\b(ctx|card)\.services\.([A-Za-z_][A-Za-z0-9_]*))/g)) {
    check(m[2], m[1] === 'card' ? cardServices : pluginServices)
  }
  for (const m of text.matchAll(/(?=\b(ctx|card)\.([A-Za-z_][A-Za-z0-9_]*))/g)) {
    check(m[2], m[1] === 'card' ? cardCtx : pluginCtx)
  }
  for (const m of text.matchAll(/(?=\bservices\.([A-Za-z_][A-Za-z0-9_]*))/g)) {
    check(m[1], anyServices)
  }
  return [...new Set(bad)]
}

function slugOf(heading: string): string {
  return heading
    .replace(/[`*_]/g, '')
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5 -]/g, '')
    .trim()
    .replace(/\s+/g, '-')
}

const docsByName = new Map(
  Object.entries(docs).map(([path, text]) => [path.split('/').pop() ?? path, text])
)

const FORBIDDEN = ['@dp/plugin-api', 'defineVueCard', 'Application Support/DesktopPet']

describe('插件文档必须与代码一致', () => {
  it('ctx / card / services 只提该上下文真实存在的成员', () => {
    const missing = Object.entries(docs).flatMap(([path, text]) => unknownMembers(path, text))
    expect([...new Set(missing)]).toEqual([])
  })

  it('成员检查能区分插件级与卡片级上下文', () => {
    expect(unknownMembers('x', 'ctx.storage')).toEqual(['x: storage'])
    expect(unknownMembers('x', 'ctx.services.storage')).toEqual(['x: storage'])
    expect(unknownMembers('x', 'card.storage')).toEqual(['x: storage'])
    expect(unknownMembers('x', 'card.services.storage')).toEqual([])
    expect(unknownMembers('x', 'ctx.services.sharedStorage')).toEqual([])
    expect(unknownMembers('x', 'ctx.services.audio')).toEqual(['x: audio'])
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

  it('文档之间的锚点链接都能落到标题或显式 id 上', () => {
    const missing: string[] = []
    for (const [path, text] of Object.entries(docs)) {
      const refs = [
        ...text.matchAll(/`(?:docs\/)?([\w.-]+\.md)#([\w\u4e00-\u9fa5-]+)`/g),
        ...text.matchAll(/\]\((?:docs\/)?([\w.-]+\.md)#([\w\u4e00-\u9fa5-]+)\)/g),
      ]
      for (const m of refs) {
        const target = docsByName.get(m[1])
        if (!target) {
          missing.push(`${path}: 没有 ${m[1]}`)
          continue
        }
        const hasId = new RegExp(`id=["']${m[2]}["']`).test(target)
        const hasHeading = target
          .split('\n')
          .some(
            (line) =>
              /^#{1,6} /.test(line) && slugOf(line.replace(/^#{1,6} /, '')) === m[2]
          )
        if (!hasId && !hasHeading) missing.push(`${path}: ${m[1]}#${m[2]}`)
      }
    }
    expect(missing).toEqual([])
  })
})
