import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingSwitchRow from '../../../../src/windows/settings/components/SettingSwitchRow.vue'

it('渲染 label/comment 并把 label 作为 ariaLabel', async () => {
  const html = await renderToString(
    h(SettingSwitchRow, { label: '置顶', comment: '始终显示' })
  )
  expect(html).toContain('dp-row-label')
  expect(html).toContain('置顶')
  expect(html).toContain('dp-row-comment')
  expect(html).toContain('aria-label="置顶"')
})

it('disabled 透传给开关，默认值仅作 null 兜底', async () => {
  const html = await renderToString(
    h(SettingSwitchRow, {
      label: '置顶',
      modelValue: null,
      defaultValue: true,
      disabled: true,
    })
  )
  expect(html).toMatch(/<md-switch[^>]*\bselected\b/)
  expect(html).toMatch(/<md-switch[^>]*\bdisabled\b/)
})
