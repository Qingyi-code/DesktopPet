// 聊天：面板上是入口，点一下把对话搬到独立卡片窗口。
// 宿主只读 main 这一个文件并用 blob import 加载，所以这里不 import 任何东西，
// 也不依赖 Vue——全部用原生 DOM。

export const HISTORY_LIMIT = 40

const ROLES = ['system', 'user', 'assistant']

/** 只留最近若干条；裁剪后首条是 assistant 的话必须丢掉——兼容接口不接受这种开头 */
export function trimHistory(messages, limit = HISTORY_LIMIT) {
  const kept = messages.slice(-limit)
  return kept.length > 0 && kept[0].role === 'assistant' ? kept.slice(1) : kept
}

/** 存储里可能是手改过的旧数据：类型不对的项直接丢，别让它把窗口搞白 */
export function loadHistory(raw) {
  if (!Array.isArray(raw)) return []
  const kept = raw
    .filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        ROLES.includes(item.role) &&
        typeof item.content === 'string'
    )
    .map(({ role, content }) => ({ role, content }))
  return trimHistory(kept)
}

/** 空白草稿与“正在发送”都不允许再发：否则连按 Enter 会并发两个请求 */
export function canSend(draft, busy) {
  return !busy && typeof draft === 'string' && draft.trim() !== ''
}

const ERROR_TEXT = {
  config: '请先在 设置 → 模型 里配置接口地址与 Key',
  auth: 'Key 不对或没有权限，去 设置 → 模型 检查',
  'rate-limit': '请求太频繁，稍后再试',
  network: '网络不通，检查代理或接口地址',
  server: '模型服务出错',
  aborted: '已停止',
}

export function errorText(code, detail) {
  if (code === 'server' && typeof detail === 'string' && detail !== '') {
    return `模型服务出错：${detail}`
  }
  return ERROR_TEXT[code] ?? '出错了，稍后再试'
}

const STYLE = `
.chat-entry {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 6px; height: 100%; box-sizing: border-box; cursor: pointer;
  color: var(--dp-color-on-surface); font-family: inherit; text-align: center;
}
.chat-entry:hover .chat-entry-title { color: var(--dp-color-primary); }
.chat-entry-icon { font-size: 26px; line-height: 1; }
.chat-entry-title { margin: 0; font-size: var(--dp-font-md, 13px); font-weight: 600; }
.chat-entry-hint { margin: 0; font-size: var(--dp-font-xs, 11px); color: var(--dp-color-on-surface-variant); }
.chat-entry-note {
  margin: 0; font-size: var(--dp-font-xs, 11px); color: var(--dp-color-error, #b3261e);
}
`

const chatCard = {
  mount(el, ctx) {
    const style = document.createElement('style')
    style.textContent = STYLE

    const wrap = document.createElement('div')
    wrap.className = 'chat-entry'

    const icon = document.createElement('div')
    icon.className = 'chat-entry-icon'
    icon.textContent = '💬'

    const title = document.createElement('p')
    title.className = 'chat-entry-title'
    title.textContent = '点击开始聊天'

    const hint = document.createElement('p')
    hint.className = 'chat-entry-hint'
    hint.textContent = '在独立窗口里对话'

    const note = document.createElement('p')
    note.className = 'chat-entry-note'

    wrap.append(icon, title, hint, note)
    el.append(style, wrap)

    const open = () => {
      note.textContent = ''
      ctx
        .requestExpand({ title: '聊天' })
        .then((result) => {
          if (result.ok) return
          note.textContent =
            result.reason === 'too-many-windows'
              ? '窗口开太多了，关掉几个再试'
              : '这张卡不支持独立窗口'
        })
        .catch((err) => {
          note.textContent = '打开窗口失败'
          ctx.log.warn('打开聊天窗口失败', err)
        })
    }

    wrap.addEventListener('click', open)

    return () => {
      wrap.removeEventListener('click', open)
    }
  },
}

export function activate(ctx) {
  ctx.registerCard('chat', chatCard)
  ctx.log.info('聊天已激活')
}
