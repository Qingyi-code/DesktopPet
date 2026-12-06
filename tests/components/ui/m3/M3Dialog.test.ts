import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import M3Dialog from '../../../../src/components/ui/m3/M3Dialog.vue'

it('三个 slot 都渲染在 md-dialog 内', async () => {
  const html = await renderToString(
    h(
      M3Dialog,
      { open: true },
      {
        headline: () => '添加模型',
        default: () => '内容',
        actions: () => '按钮',
      }
    )
  )
  expect(html).toContain('<md-dialog')
  // md-dialog 只渲染 icon/headline/content/actions 四个具名 slot：
  // 正文不挂 slot="content" 会整块不显示（只剩标题与按钮）
  expect(html).toMatch(/<div[^>]*slot="headline"/)
  expect(html).toMatch(/<div[^>]*slot="content"/)
  expect(html).toMatch(/<div[^>]*slot="actions"/)
  expect(html).toContain('添加模型')
  expect(html).toContain('内容')
  expect(html).toContain('按钮')
})

it('声明 cancel 事件供父级关闭', () => {
  expect(M3Dialog.emits).toContain('cancel')
})
