import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ThemePane from '../../../src/windows/settings/ThemePane.vue'
import { DEFAULT_SETTINGS } from '../../../src/services/settings'

function render(): Promise<string> {
  const app = createSSRApp({
    render: () => h(ThemePane, { settings: DEFAULT_SETTINGS, apply: async () => {} }),
  })
  return renderToString(app)
}

it('只保留明暗与生成入口，生成表单在悬浮窗内', async () => {
  const html = await render()
  expect(html).toContain('跟随系统')
  expect(html).toContain('＋ 生成主题')
  expect(html).not.toContain('种子色')
  expect(html).not.toContain('重新生成')
  expect(html).not.toContain('配色编辑')
  expect(html).not.toContain('主色上的文字')
})

it('背景/模糊/透明度已移出主题页', async () => {
  const html = await render()
  expect(html).not.toContain('模糊度')
  expect(html).not.toContain('卡片背景透明度')
})

it('明暗三档由 SettingChipRow 渲染', async () => {
  const html = await render()
  expect(html.match(/<md-filter-chip/g)).toHaveLength(3)
  expect(html).toContain('aria-label="明暗：跟随系统"')
})

it('圆角编辑入口已移除', async () => {
  const html = await render()
  expect(html).not.toContain('圆角')
  expect(html).not.toContain('恢复默认')
})

it('保存按钮与顶部提示条已移除', async () => {
  const html = await render()
  expect(html).not.toContain('将当前配色保存到主题库')
  expect(html).not.toContain('主题名称')
  expect(html).not.toContain('未保存')
})
