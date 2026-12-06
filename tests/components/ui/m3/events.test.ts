import { expect, it } from 'vitest'
import { readBoolean, readNumberValue, readStringValue } from '../../../../src/components/ui/m3/events'

it('boolean 只在严格 true 时为真', () => {
  expect(readBoolean({ selected: true }, 'selected')).toBe(true)
  expect(readBoolean({ selected: false }, 'selected')).toBe(false)
  expect(readBoolean({ selected: 'true' }, 'selected')).toBe(false)
  expect(readBoolean(null, 'checked')).toBe(false)
})

it('字符串与数字读值', () => {
  expect(readStringValue({ value: 'x' })).toBe('x')
  expect(readStringValue({ value: 3 })).toBe('')
  expect(readStringValue(null)).toBe('')
  expect(readNumberValue({ value: 42 })).toBe(42)
  expect(readNumberValue({ value: '42' })).toBe(42)
  expect(readNumberValue(null)).toBe(0)
})
