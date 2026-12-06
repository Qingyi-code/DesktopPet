import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingActionRow from '../../../../src/windows/settings/components/SettingActionRow.vue'

it('按 tone 渲染内置按钮并透传 disabled', async () => {
  const html = await renderToString(
    h(SettingActionRow, { label: '重置', comment: '清空布局', tone: 'outlined', actionLabel: '重置布局', disabled: true })
  )
  expect(html).toContain('dp-row-comment')
  expect(html).toContain('<md-outlined-button')
  expect(html).toMatch(/<md-outlined-button[^>]*\bdisabled\b/)
  expect(html).toContain('重置布局')
  expect(SettingActionRow.emits).toContain('click')
})

it('#action 插槽替换内置按钮且不包额外 DOM', async () => {
  const html = await renderToString(
    h(SettingActionRow, { label: '测试', actionLabel: '忽略' }, {
      action: () => h('md-filled-button', '测试连接'),
    })
  )
  expect(html).toContain('<md-filled-button')
  expect(html).toContain('测试连接')
  expect(html).not.toContain('忽略')
})
