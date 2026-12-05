// 聊天：面板上是入口，点一下把对话搬到独立卡片窗口。
// 宿主只读 main 这一个文件并用 blob import 加载，所以这里不 import 任何东西，
// 也不依赖 Vue——全部用原生 DOM。

export const HISTORY_LIMIT = 40

/** 固定一句；不做配置界面，用户要换语气就去改代码 */
export const SYSTEM_PROMPT = '你是一个简洁、直接的中文助手。回答尽量短，必要时才展开。'

const HISTORY_ROLES = ['user', 'assistant']

/** 只留最近若干条；裁剪后开头若是 assistant（可能连着好几条）就一律丢掉——
 *  兼容接口不接受这种开头 */
export function trimHistory(messages, limit = HISTORY_LIMIT) {
  const kept = messages.slice(-limit)
  let start = 0
  while (start < kept.length && kept[start].role === 'assistant') start += 1
  return kept.slice(start)
}

/** 存储里可能是手改过的旧数据：类型不对的项直接丢，别让它把窗口搞白 */
export function loadHistory(raw) {
  if (!Array.isArray(raw)) return []
  const kept = raw
    .filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        HISTORY_ROLES.includes(item.role) &&
        typeof item.content === 'string'
    )
    .map(({ role, content }) => ({ role, content }))
  return trimHistory(kept)
}

/** 追加一条并立刻裁剪：上限不能只在开窗读历史时生效，否则长会话会无限长 */
export function pushMessage(history, message, limit = HISTORY_LIMIT) {
  if (!HISTORY_ROLES.includes(message.role)) return history.slice()
  return trimHistory([...history, message], limit)
}

/** 异步读回历史前用户可能已经发了消息：只有历史还空着才回填 */
export function shouldRestoreHistory(saved, currentLength, busy) {
  return !busy && currentLength === 0 && Array.isArray(saved) && saved.length > 0
}

/* ---------- 会话索引 ---------- */

/** 会话太多既翻不过来，也会把 1MB 存储额度吃光 */
export const CONVERSATION_LIMIT = 30

const TITLE_CHARS = 16
const DEFAULT_TITLE = '新对话'
const LEGACY_TITLE = '以前的对话'

/** 标题取首条消息的开头；换行压成空格，空白给默认值 */
export function titleFromText(text) {
  const flat = String(text ?? '')
    .trim()
    .replace(/\s+/g, ' ')
  if (flat === '') return DEFAULT_TITLE
  const chars = Array.from(flat)
  return chars.length > TITLE_CHARS ? `${chars.slice(0, TITLE_CHARS).join('')}…` : flat
}

export function newConversation(id, now) {
  return { id, title: DEFAULT_TITLE, createdAt: now, updatedAt: now }
}

/** 存储里可能是手改过的旧数据：字段不全的项直接丢，别让侧栏崩 */
export function loadConversations(raw) {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        item.id !== '' &&
        typeof item.title === 'string' &&
        Number.isFinite(item.createdAt) &&
        Number.isFinite(item.updatedAt)
    )
    .map(({ id, title, createdAt, updatedAt }) => ({ id, title, createdAt, updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, CONVERSATION_LIMIT)
}

export function findConversation(list, id) {
  return list.find((item) => item.id === id) ?? null
}

/** 满了返回 null：由调用方挡住新建并说明原因，不静默丢旧的 */
export function addConversation(list, conversation, limit = CONVERSATION_LIMIT) {
  if (list.length >= limit) return null
  return [conversation, ...list]
}

export function renameConversation(list, id, title) {
  // 用户手打的名字原样保留（列表里靠 CSS 省略），只有空白才当没改
  const next = String(title ?? '')
    .trim()
    .replace(/\s+/g, ' ')
  return list.map((item) => (item.id === id && next !== '' ? { ...item, title: next } : item))
}

export function removeConversation(list, id) {
  return list.filter((item) => item.id !== id)
}

/** 发完一轮就把会话顶到最前，列表顺序即最近使用的顺序 */
export function touchConversation(list, id, now) {
  const target = findConversation(list, id)
  if (!target) return list.slice()
  return [{ ...target, updatedAt: now }, ...list.filter((item) => item.id !== id)]
}

/** 老版本只有一条 `history`：升级后接管成一个会话，只迁一次 */
export function migrateLegacy(index, rawHistory, id, now) {
  if (Array.isArray(index) && index.length > 0) return null
  const messages = loadHistory(rawHistory)
  if (messages.length === 0) return null
  return {
    conversation: { id, title: LEGACY_TITLE, createdAt: now, updatedAt: now },
    messages,
  }
}

/** 撞 1MB 总额时宿主抛的是 QUOTA_EXCEEDED 文本，别把它原样丢给用户 */
export function storageErrorText(err) {
  const message = String((err && err.message) || '')
  if (message.includes('QUOTA_EXCEEDED')) return '存储空间满了，删掉一些旧会话再试'
  return '保存失败，稍后再试'
}

/** 空白草稿与“正在发送”都不允许再发：否则连按 Enter 会并发两个请求 */
export function canSend(draft, busy) {
  return !busy && typeof draft === 'string' && draft.trim() !== ''
}

/** 系统提示在前，历史在中间，新消息在最后；不改入参 */
export function buildRequest(history, text) {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history,
    { role: 'user', content: text },
  ]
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

/** 开窗失败要按原因说人话，别把「创建失败」说成「不支持」 */
export function expandErrorText(reason) {
  if (reason === 'too-many-windows') return '窗口开太多了，关掉几个再试'
  if (reason === 'not-supported') return '这张卡不支持独立窗口'
  return '打开窗口失败'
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
.chat-entry-note { margin: 0; font-size: var(--dp-font-xs, 11px); color: var(--dp-color-error, #b3261e); }

.chat-window {
  display: flex; flex-direction: column; gap: 8px; height: 100%; box-sizing: border-box;
  color: var(--dp-color-on-surface); font-family: inherit;
}
.chat-log {
  flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column;
  gap: 8px; padding: 2px;
}
.chat-empty { margin: auto; font-size: var(--dp-font-sm, 12px); color: var(--dp-color-on-surface-variant); }
.chat-row { display: flex; }
.chat-row.is-user { justify-content: flex-end; }
.chat-bubble {
  max-width: 82%; padding: 8px 10px; border-radius: 12px; white-space: pre-wrap;
  word-break: break-word; font-size: var(--dp-font-sm, 12px); line-height: 1.5;
  background: var(--dp-color-surface-container-high);
}
.chat-row.is-user .chat-bubble { background: var(--dp-color-primary); color: var(--dp-color-on-primary); }
.chat-bubble.is-error {
  background: transparent; border: 1px solid var(--dp-color-error, #b3261e);
  color: var(--dp-color-error, #b3261e);
}
.chat-bubble.is-streaming::after { content: '▍'; animation: chat-blink 1s steps(1) infinite; }
@keyframes chat-blink { 50% { opacity: 0; } }
.chat-compose { display: flex; gap: 8px; align-items: flex-end; }
.chat-input {
  flex: 1; min-height: 38px; max-height: 120px; resize: none; box-sizing: border-box;
  padding: 8px 10px; border-radius: 10px; font: inherit; font-size: var(--dp-font-sm, 12px);
  border: 1px solid var(--dp-color-outline, #78838f); background: transparent;
  color: inherit; outline: none;
}
.chat-input:focus { border-color: var(--dp-color-primary); }
.chat-input::placeholder { color: var(--dp-color-on-surface-variant); }
.chat-btn {
  border: 0; border-radius: 10px; padding: 9px 14px; cursor: pointer; font: inherit;
  font-size: var(--dp-font-sm, 12px); background: var(--dp-color-surface-container-high);
  color: var(--dp-color-on-surface);
}
.chat-btn.primary { background: var(--dp-color-primary); color: var(--dp-color-on-primary); font-weight: 600; }
.chat-btn:disabled { opacity: 0.5; cursor: default; }
.chat-foot {
  display: flex; justify-content: space-between; align-items: center;
  font-size: var(--dp-font-xs, 11px); color: var(--dp-color-on-surface-variant);
}
.chat-clear { border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; padding: 0; }
.chat-clear:hover { color: var(--dp-color-error, #b3261e); }
`

/** 面板里的入口：整张卡可点，失败原因写在卡片上 */
function mountEntry(el, ctx) {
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
          note.textContent = expandErrorText(result.reason)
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
}

/** 独立窗口里的对话本体 */
function mountChat(el, ctx) {
  const style = document.createElement('style')
  style.textContent = STYLE

  const root = document.createElement('div')
  root.className = 'chat-window'

  const logEl = document.createElement('div')
  logEl.className = 'chat-log'

  const emptyEl = document.createElement('p')
  emptyEl.className = 'chat-empty'
  emptyEl.textContent = '开始聊点什么吧'
  logEl.append(emptyEl)

  const compose = document.createElement('div')
  compose.className = 'chat-compose'

  const input = document.createElement('textarea')
  input.className = 'chat-input'
  input.placeholder = '说点什么…'
  input.rows = 1

  const sendBtn = document.createElement('button')
  sendBtn.type = 'button'
  sendBtn.className = 'chat-btn primary'
  sendBtn.textContent = '发送'

  compose.append(input, sendBtn)

  const foot = document.createElement('div')
  foot.className = 'chat-foot'

  const clearBtn = document.createElement('button')
  clearBtn.type = 'button'
  clearBtn.className = 'chat-clear'
  clearBtn.textContent = '清空对话'

  const countEl = document.createElement('span')
  countEl.className = 'chat-count'

  foot.append(clearBtn, countEl)
  root.append(logEl, compose, foot)
  el.append(style, root)

  let history = []
  let busy = false
  let stopRequested = false
  let disposed = false

  const syncCount = () => {
    countEl.textContent = `${history.length} 条`
  }

  const syncSend = () => {
    sendBtn.textContent = busy ? '停止' : '发送'
    sendBtn.disabled = busy ? false : !canSend(input.value, false)
  }

  const scrollToBottom = () => {
    logEl.scrollTop = logEl.scrollHeight
  }

  const appendBubble = (role, content) => {
    const row = document.createElement('div')
    row.className = `chat-row is-${role}`
    const bubble = document.createElement('div')
    bubble.className = 'chat-bubble'
    bubble.textContent = content
    row.append(bubble)
    logEl.append(row)
    return bubble
  }

  const persist = () => {
    ctx.services.storage.set('history', history).catch((err) => {
      ctx.log.warn('保存聊天历史失败', err)
    })
  }

  const send = async () => {
    const text = input.value.trim()
    if (!canSend(text, busy)) return

    // 请求要在把这条用户消息塞进历史**之前**拼：buildRequest 自己会追加
    const messages = buildRequest(history, text)

    input.value = ''
    busy = true
    stopRequested = false
    syncSend()

    if (emptyEl.parentNode) emptyEl.remove()
    // 用户消息立刻落盘：即使这一轮出错或窗口被关，重开也能看到自己说过什么
    history = pushMessage(history, { role: 'user', content: text })
    appendBubble('user', text)
    syncCount()
    persist()
    scrollToBottom()

    const bubble = appendBubble('assistant', '')
    bubble.classList.add('is-streaming')

    let answer = ''
    let failed = false
    let stopped = false
    try {
      for await (const piece of ctx.services.llm.chat({ messages })) {
        // 先看停止标志再拼接：否则点了停止还会多显示一段
        if (stopRequested) {
          stopped = true
          break
        }
        answer += piece
        bubble.textContent = answer
        scrollToBottom()
      }
      if (stopped) bubble.textContent = `${answer}（已停止）`
    } catch (err) {
      failed = true
      bubble.textContent = errorText(err && err.code, err && err.message)
      bubble.classList.add('is-error')
      ctx.log.warn('聊天请求失败', err)
    } finally {
      bubble.classList.remove('is-streaming')
      busy = false
      stopRequested = false
      syncSend()
      // 出错的这一轮不写 assistant：错误气泡不是模型说的话。
      // 「（已停止）」只做界面提示，不能混进历史被当成模型输出再发出去。
      if (!failed && answer !== '') {
        history = pushMessage(history, { role: 'assistant', content: answer })
        syncCount()
        persist()
      }
      if (disposed) return
      input.focus()
    }
  }

  const onSendClick = () => {
    if (busy) {
      stopRequested = true
      return
    }
    void send()
  }

  const onClearClick = () => {
    if (busy) return
    history = []
    logEl.replaceChildren(emptyEl)
    syncCount()
    ctx.services.storage.remove('history').catch((err) => {
      ctx.log.warn('清空聊天历史失败', err)
    })
  }

  sendBtn.addEventListener('click', onSendClick)

  clearBtn.addEventListener('click', onClearClick)

  input.addEventListener('input', syncSend)
  const onKeydown = (event) => {
    // 中文输入法用 Enter 上屏候选词：那不是发送
    if (event.isComposing || event.keyCode === 229) return
    if (event.key !== 'Enter' || event.shiftKey) return
    event.preventDefault()
    if (busy) return
    void send()
  }
  input.addEventListener('keydown', onKeydown)

  ctx.services.storage
    .get('history')
    .then((raw) => {
      if (disposed) return
      const restored = loadHistory(raw)
      if (!shouldRestoreHistory(restored, history.length, busy)) return
      history = restored
      if (emptyEl.parentNode) emptyEl.remove()
      restored.forEach((message) => appendBubble(message.role, message.content))
      syncCount()
      scrollToBottom()
    })
    .catch((err) => {
      ctx.log.warn('读取聊天历史失败', err)
    })

  syncCount()
  syncSend()

  return () => {
    // 关窗口时请求必须停：开着循环会一直读到流结束，继续花用户的钱
    disposed = true
    stopRequested = true
    input.removeEventListener('input', syncSend)
    input.removeEventListener('keydown', onKeydown)
    sendBtn.removeEventListener('click', onSendClick)
    clearBtn.removeEventListener('click', onClearClick)
  }
}

const chatCard = {
  mount(el, ctx) {
    return ctx.isExpanded ? mountChat(el, ctx) : mountEntry(el, ctx)
  },
}

export function activate(ctx) {
  ctx.registerCard('chat', chatCard)
  ctx.log.info('聊天已激活')
}
