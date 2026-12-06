import { expect, it } from 'vitest'
// @ts-expect-error type error without @types/node package
import { readFileSync } from 'node:fs'

// spec 迁移原则"只换控件外观、不换布局"：迁移控件保留必要的布局/尺寸钩子，
// 防止窄卡下溢出（审查 Important #2）
const chatStyle = readFileSync(new URL('./chat/index.js', import.meta.url), 'utf8')
const weatherStyle = readFileSync(new URL('./weather/index.js', import.meta.url), 'utf8')

it('迁移后的控件保留布局钩子', () => {
  // chat："+ 新对话"占满整行；三个下拉限宽防溢出
  expect(chatStyle).toContain('.chat-new { flex: 1;')
  expect(chatStyle).toContain('.chat-llm-select { max-width: 160px;')
  // weather：编辑态输入框撑满 .wx-form 行
  expect(weatherStyle).toContain('{ flex: 1; min-width: 0; }')
})
