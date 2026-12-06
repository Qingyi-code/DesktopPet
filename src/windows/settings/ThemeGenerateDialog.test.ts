import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ThemeGenerateDialog from './ThemeGenerateDialog.vue'
import type { ThemeSource } from '../../theme/types'

const source: ThemeSource = { seed: '#0B57D0', variant: 'tonalSpot', contrast: 0 }

function render(src: ThemeSource): Promise<string> {
  return renderToString(
    createSSRApp({
      render: () =>
        h(ThemeGenerateDialog, {
          source: src,
          themeDirty: false,
          submit: async () => true,
          close: () => {},
        }),
    })
  )
}

it('从当前主题 source 初始化底稿', async () => {
  const html = await render(source)
  expect(html).toContain('种子色')
  expect(html).toContain('重新生成')
  expect(html).toContain('value="#0B57D0"')
})

it('换主题重开不残留上次草稿', async () => {
  const html = await render({ seed: '#2E6B45', variant: 'vibrant', contrast: 1 })
  expect(html).toContain('value="#2E6B45"')
  expect(html).not.toContain('#0B57D0')
})
