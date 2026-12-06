import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ComposeBox from './ComposeBox.vue'

// 只渲染结构：下拉的禁用态与文案，点击行为要真窗口
function chatStub(overrides = {}) {
  return {
    hint: '',
    attachments: [],
    draft: '',
    busy: false,
    currentId: 'c1',
    models: [],
    modelsError: '',
    locked: () => false,
    currentModel: () => null,
    currentThinking: () => 'off',
    currentContext: () => 40,
    setModel: () => {},
    setThinking: () => {},
    setContext: () => {},
    thinkingChoices: () => [{ value: 'off', label: '关' }],
    contextChoices: () => [
      { value: 0, label: '不带历史' },
      { value: 40, label: '全部' },
    ],
    contextDisabled: () => true,
    addFiles: () => {},
    send: () => {},
    onSendClick: () => {},
    removeAttachment: () => {},
    ...overrides,
  }
}

function render(chat) {
  return renderToString(createSSRApp({ render: () => h(ComposeBox, { chat }) }))
}

function selectsOf(html) {
  return [...html.matchAll(/<md-outlined-select[^>]*>/g)].map((match) => match[0])
}

it('没有模型时第一个下拉显示宿主给的原因', async () => {
  const html = await render(chatStub({ modelsError: '模型不可用：用户关闭了插件调用模型' }))
  expect(html).toContain('用户关闭了插件调用模型')
  expect(selectsOf(html)).toHaveLength(3)
  expect(html).toContain('menu-positioning="fixed"')
})

it('三个下拉带 aria-label，诗酱时后两个禁用', async () => {
  const html = await render(
    chatStub({
      currentModel: () => ({ id: 's', capabilities: { thinking: [], context: false } }),
    })
  )
  const [model, thinking, context] = selectsOf(html)
  expect(model).toContain('aria-label="模型"')
  expect(thinking).toContain('aria-label="思考"')
  expect(context).toContain('aria-label="上下文"')
  expect(model).not.toContain('disabled')
  expect(thinking).toContain('disabled')
  expect(context).toContain('disabled')
})
