import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import LlmPane from '../../../src/windows/settings/LlmPane.vue'
import { createModel } from '../../../src/services/llm/models'
import { DEFAULT_SETTINGS } from '../../../src/services/settings'
import type { Settings } from '../../../src/services/settings'

// 只渲染结构：层级与点击关闭要真窗口才看得出，这里锁住「列表 + 添加在最后」
function settingsWith(models: Settings['llm']['models'], activeId: string | null): Settings {
  return { ...DEFAULT_SETTINGS, llm: { models, activeId, allowPlugins: true } }
}

function render(settings: Settings): Promise<string> {
  const app = createSSRApp({ render: () => h(LlmPane, { settings, apply: async () => {} }) })
  return renderToString(app)
}

it('模型按顺序渲染，添加按钮在最后一行，使用中与类型有标记', async () => {
  const models = [createModel('openai', 'a', 'A 模型'), createModel('shijiang', 'b', 'B 模型')]
  const html = await render(settingsWith(models, 'a'))
  expect(html).toContain('A 模型')
  expect(html).toContain('B 模型')
  expect(html.indexOf('添加模型')).toBeGreaterThan(html.indexOf('B 模型'))
  expect(html).toContain('使用中')
  expect(html).toContain('诗酱')
  expect(html).toContain('md-switch')
  expect(html).toContain('md-filled-button')
})

it('一条模型都没有时给提示，而不是空白', async () => {
  const html = await render(settingsWith([], null))
  expect(html).toContain('还没有模型')
  expect(html).toContain('添加模型')
})
