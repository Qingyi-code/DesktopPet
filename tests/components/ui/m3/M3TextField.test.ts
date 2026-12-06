import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import M3TextField from '../../../../src/components/ui/m3/M3TextField.vue'

it('密码框带 type/value/aria-label', async () => {
  const html = await renderToString(
    h(M3TextField, { modelValue: 'secret', type: 'password', ariaLabel: 'API Key' })
  )
  expect(html).toContain('<md-outlined-text-field')
  expect(html).toContain('type="password"')
  expect(html).toContain('value="secret"')
  expect(html).toContain('aria-label="API Key"')
})
