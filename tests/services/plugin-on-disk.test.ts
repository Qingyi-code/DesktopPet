import { describe, expect, it } from 'vitest'
import type { PluginManifest } from '../../src/services/plugin-registry'

/**
 * 守门测试：`plugins/` 下的文件夹是给人手动安装的，装不进去的插件不该被提交进来。
 * 这里按宿主真实规则校验——id 必须等于目录名、入口必须是能 blob import 的原生 ESM。
 */
const manifests = import.meta.glob('../../plugins/*/manifest.json', {
  eager: true,
  import: 'default',
}) as Record<string, PluginManifest>

const sources = import.meta.glob('../../plugins/*/index.js', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

function dirName(path: string): string {
  const parts = path.split('/')
  return parts[parts.length - 2]
}

describe('plugins/ 下的插件必须能装进去', () => {
  it('至少有三个示例插件', () => {
    expect(Object.keys(manifests).length).toBeGreaterThanOrEqual(3)
  })

  it.each(Object.keys(manifests))('%s 的清单与入口自洽', (path) => {
    const manifest = manifests[path]
    const dir = dirName(path)

    expect(manifest.id).toBe(dir)
    expect(dir).toMatch(/^[A-Za-z0-9][A-Za-z0-9._-]*$/)

    const cards = manifest.contributes?.cards ?? []
    expect(cards.length).toBeGreaterThan(0)
    for (const card of cards) {
      expect(card.sizes.length).toBeGreaterThan(0)
      for (const size of card.sizes) {
        expect(size.w).toBeGreaterThanOrEqual(1)
        expect(size.w).toBeLessThanOrEqual(8)
        expect(size.h).toBeGreaterThanOrEqual(1)
      }
    }

    const main = manifest.main ?? 'index.js'
    const source = sources[path.replace('manifest.json', main)]
    expect(source).toBeTruthy()
    // 源码形态是 `export function activate`；构建产物（Vue 插件）压缩后是 `export { X as activate }`
    expect(source).toMatch(/export function activate|export\s*\{[^}]*\bas activate\b/)
    // 宿主用 blob import 加载：顶层 import 会让它在运行时直接失败
    expect(source).not.toMatch(/^import\s/m)
  })
})
