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
    .map(({ role, content, images }) => {
      const clean = Array.isArray(images)
        ? images
            .filter((img) => img && typeof img.name === 'string' && typeof img.mime === 'string')
            .map(({ name, mime }) => ({ name, mime }))
        : []
      return clean.length > 0 ? { role, content, images: clean } : { role, content }
    })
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
const IMAGE_TITLE = '图片对话'
/** 纯图消息的字节丢了以后，至少给模型一句话，别发空的 content */
const IMAGE_PLACEHOLDER = '[图片]'

/** 标题取首条消息的开头；换行压成空格，空白给默认值 */
export function titleFromText(text) {
  const flat = String(text ?? '')
    .trim()
    .replace(/\s+/g, ' ')
  if (flat === '') return DEFAULT_TITLE
  const chars = Array.from(flat)
  return chars.length > TITLE_CHARS ? `${chars.slice(0, TITLE_CHARS).join('')}…` : flat
}

/** 会话还没起名时，用第一条消息定标题；已经有名字就不动 */
export function nextTitle(currentTitle, message) {
  if (currentTitle !== DEFAULT_TITLE) return null
  const text = typeof message.content === 'string' ? message.content : ''
  if (text.trim() !== '') return titleFromText(text)
  if (Array.isArray(message.images) && message.images.length > 0) return IMAGE_TITLE
  return null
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
    .map(({ id, title, createdAt, updatedAt, files }) => {
      const keepFiles = Array.isArray(files)
        ? files.filter((name) => typeof name === 'string' && name !== '')
        : []
      const item = { id, title, createdAt, updatedAt }
      // 只记名字：用来在裁剪、删除会话时把对应文件一起删掉
      if (keepFiles.length > 0) item.files = keepFiles
      return item
    })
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

/** 会话引用了哪些图片文件：裁剪历史与删会话都靠它回收 */
export function setConversationFiles(list, id, files) {
  return list.map((item) => (item.id === id ? { ...item, files: files.slice() } : item))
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

/** 撞 1MB 总额时宿主抛的是 QUOTA_EXCEEDED 文本，别把它原样丢给用户。
 *  invoke 拒绝时给的是字符串，不是 Error，两种都要认 */
export function storageErrorText(err) {
  const message = err instanceof Error ? err.message : String(err ?? '')
  if (message.includes('QUOTA_EXCEEDED')) {
    // 262144 是单键上限：删别的会话没用，得先把这个会话变短
    if (message.includes('262144')) return '这个会话太长了，删掉些旧消息再试'
    return '存储空间满了，删掉一些旧会话再试'
  }
  return '保存失败，稍后再试'
}

/** 空白草稿与“正在发送”都不允许再发：否则连按 Enter 会并发两个请求。
 *  只有图没有字也算有内容 */
export function canSend(draft, busy, attachmentCount = 0) {
  if (busy) return false
  if (attachmentCount > 0) return true
  return typeof draft === 'string' && draft.trim() !== ''
}

/** 一条消息最多几张图、单张多大：超过 10MB 的图 base64 后会把请求撑爆 */
export const MAX_IMAGES = 4
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024

/** 请求里最多带几条带图消息、共几张图：历史图每轮重传，额度吃不消 */
export const MAX_SEND_IMAGE_MESSAGES = 3
export const MAX_SEND_IMAGES = 8

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

export function checkImage(file, attachedCount) {
  if (!file || !IMAGE_TYPES.includes(file.type)) return 'type'
  if (Number(file.size) > MAX_IMAGE_BYTES) return 'size'
  if (attachedCount >= MAX_IMAGES) return 'count'
  return null
}

export function imageIssueText(reason) {
  if (reason === 'type') return '只支持 PNG / JPEG / WebP / GIF'
  if (reason === 'size') return '这张图超过 10MB'
  if (reason === 'count') return `最多 ${MAX_IMAGES} 张`
  return '这张图加不进来'
}

/** 图在前、文字在后；没有图就还是字符串，别把纯文字消息改成数组 */
export function buildContent(text, dataUrls) {
  const urls = Object.values(dataUrls || {}).filter((url) => typeof url === 'string' && url !== '')
  const body = String(text ?? '')
  if (urls.length === 0) return body
  const parts = urls.map((url) => ({ type: 'image_url', image_url: { url } }))
  if (body.trim() !== '') parts.push({ type: 'text', text: body })
  return parts
}

/** 历史消息 → 请求消息：拿不到字节的图按纯文字发，不阻塞也不报错 */
function messageOf(message, dataUrls, maxImages) {
  const hasImages = Array.isArray(message.images) && message.images.length > 0
  const images = hasImages ? message.images.slice(0, maxImages) : []
  const urls = images
    .map((img) => dataUrls[img.name])
    .filter((url) => typeof url === 'string' && url !== '')

  if (urls.length === 0) {
    // 纯图消息的字节丢了以后 content 会是空串，兼容接口不接受
    const content = hasImages && message.content === '' ? IMAGE_PLACEHOLDER : message.content
    return { role: message.role, content }
  }
  return { role: message.role, content: buildContent(message.content, urls) }
}

/** 系统提示在前，历史在中间，新消息在最后；不改入参。
 *  图片按「最近 3 条带图消息、共 8 张」裁剪，最新一条永远带图 */
export function buildRequest(history, userMessage, dataUrls = {}) {
  const all = [...history, userMessage]
  let messageBudget = MAX_SEND_IMAGE_MESSAGES
  let imageBudget = MAX_SEND_IMAGES
  const out = new Array(all.length)

  for (let i = all.length - 1; i >= 0; i -= 1) {
    const message = all[i]
    const isNewest = i === all.length - 1
    const count = Array.isArray(message.images) ? message.images.length : 0
    if (count === 0 || (!isNewest && (messageBudget <= 0 || imageBudget <= 0))) {
      out[i] = { role: message.role, content: message.content }
      continue
    }
    const allowed = isNewest ? count : Math.min(count, imageBudget)
    const next = messageOf(message, dataUrls, allowed)
    out[i] = next
    const used = Array.isArray(next.content)
      ? next.content.filter((part) => part.type === 'image_url').length
      : 0
    if (used === 0) continue
    imageBudget -= used
    messageBudget -= 1
  }

  return [{ role: 'system', content: SYSTEM_PROMPT }, ...out]
}

/** 删会话时要把这些文件一起删掉，否则 200MB 配额会被孤儿文件吃满 */
export function imagesOfConversation(messages) {
  return (messages || []).flatMap((message) =>
    Array.isArray(message.images) ? message.images.map((img) => img.name) : []
  )
}

export function countImages(messages) {
  return imagesOfConversation(messages).length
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
.chat-entry-title { margin: 0; font-size: var(--dp-font-md); font-weight: 600; }
.chat-entry-hint { margin: 0; font-size: var(--dp-font-xs); color: var(--dp-color-on-surface-variant); }
.chat-entry-note { margin: 0; font-size: var(--dp-font-xs); color: var(--dp-color-error); }

.chat-shell {
  position: relative; display: flex; height: 100%; box-sizing: border-box;
  color: var(--dp-color-on-surface); font-family: inherit;
}
.chat-side {
  width: 220px; flex: none; display: flex; flex-direction: column; gap: 8px;
  padding: 10px 8px; box-sizing: border-box; overflow: hidden;
  border-right: 1px solid var(--dp-color-outline-variant);
}
.chat-side-head { display: flex; }
.chat-new {
  flex: 1; border: 1px solid var(--dp-color-outline-variant); border-radius: 10px;
  background: transparent; color: inherit; font: inherit; font-size: var(--dp-font-sm);
  padding: 8px 10px; text-align: left; cursor: pointer;
}
.chat-new:hover { background: var(--dp-color-surface-container-high); }
.chat-new:disabled { opacity: 0.5; cursor: default; }
.chat-side-list {
  flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 2px;
}
.chat-side-item {
  display: flex; align-items: center; gap: 4px; padding: 7px 8px;
  border-radius: 8px; cursor: pointer;
}
.chat-side-item:hover { background: var(--dp-color-surface-container-low); }
.chat-side-item.is-active { background: var(--dp-color-surface-container-high); }
.chat-side-item-title {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: var(--dp-font-sm);
}
.chat-side-item-del {
  flex: none; border: 0; background: transparent; color: inherit; font: inherit;
  padding: 0 2px; cursor: pointer; opacity: 0; white-space: nowrap;
}
.chat-side-item:hover .chat-side-item-del,
.chat-side-item-del.is-armed { opacity: 1; }
.chat-side-item-del.is-armed { color: var(--dp-color-error); }
.chat-rename {
  width: 100%; min-width: 0; box-sizing: border-box; font: inherit; font-size: var(--dp-font-sm);
  padding: 2px 4px; border-radius: 6px; outline: none; color: inherit;
  border: 1px solid var(--dp-color-primary); background: transparent;
}

.chat-main {
  flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 0 24px;
  box-sizing: border-box;
}
.chat-drawer {
  display: none; position: absolute; top: 8px; left: 8px; z-index: 2;
  width: 32px; height: 32px; border: 0; border-radius: 8px; cursor: pointer;
  background: var(--dp-color-surface-container-high); color: inherit; font: inherit;
}
.chat-log {
  flex: 1; min-height: 0; overflow-y: auto; width: 100%; max-width: 640px; margin: 0 auto;
  display: flex; flex-direction: column; gap: 14px; padding: 18px 0 8px; box-sizing: border-box;
}
.chat-empty {
  margin: auto; font-size: var(--dp-font-md); color: var(--dp-color-on-surface-variant);
}
.chat-row { display: flex; }
.chat-row.is-user { justify-content: flex-end; }
.chat-bubble {
  max-width: 82%; padding: 10px 14px; border-radius: 16px; white-space: pre-wrap;
  word-break: break-word; font-size: var(--dp-font-md); line-height: 1.7;
  background: var(--dp-color-surface-container-high);
}
.chat-row.is-user .chat-bubble { background: var(--dp-color-primary); color: var(--dp-color-on-primary); }
.chat-row.is-assistant .chat-bubble {
  max-width: 100%; padding: 2px 0; background: transparent; color: inherit;
}
.chat-bubble.is-error {
  background: transparent; border: 1px solid var(--dp-color-error); color: var(--dp-color-error);
}
.chat-bubble.is-streaming::after { content: '▍'; animation: chat-blink 1s steps(1) infinite; }
@keyframes chat-blink { 50% { opacity: 0; } }

.chat-hint, .chat-compose, .chat-foot {
  width: 100%; max-width: 640px; margin: 0 auto; box-sizing: border-box;
}
.chat-hint { font-size: var(--dp-font-xs); color: var(--dp-color-on-surface-variant); padding-bottom: 6px; }
.chat-compose {
  display: flex; flex-direction: column; gap: 6px; padding: 8px;
  border-radius: 18px; background: var(--dp-color-surface-container-high);
}
.chat-compose-row { display: flex; align-items: flex-end; gap: 8px; }
.chat-plus {
  flex: none; width: 36px; height: 36px; border-radius: 50%; cursor: pointer;
  border: 1px solid var(--dp-color-outline-variant); background: transparent;
  color: var(--dp-color-on-surface-variant); font: inherit; font-size: 18px; line-height: 1;
}
.chat-plus:disabled { opacity: 0.45; cursor: default; }
.chat-attach-strip { display: flex; gap: 8px; flex-wrap: wrap; padding: 2px 2px 0; }
.chat-attach {
  position: relative; width: 64px; height: 64px; border-radius: 10px; overflow: hidden;
  background: var(--dp-color-surface-container-highest);
}
.chat-attach img { width: 100%; height: 100%; object-fit: cover; display: block; }
.chat-attach-del {
  position: absolute; top: 2px; right: 2px; width: 18px; height: 18px; padding: 0;
  border: 0; border-radius: 50%; cursor: pointer; font: inherit; font-size: 11px; line-height: 1;
  background: var(--dp-color-on-surface); color: var(--dp-color-surface);
}
.chat-thumbs { display: flex; gap: 8px; flex-wrap: wrap; }
.chat-thumb {
  width: 104px; height: 104px; padding: 0; border: 0; border-radius: 10px; overflow: hidden;
  cursor: zoom-in; background: var(--dp-color-surface-container-highest);
}
.chat-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.chat-text { white-space: pre-wrap; }
.chat-lightbox {
  position: fixed; inset: 0; z-index: 10; display: flex; align-items: center;
  justify-content: center; padding: 24px; cursor: zoom-out;
  background: rgba(0, 0, 0, 0.72);
}
.chat-lightbox[hidden] { display: none; }
.chat-lightbox img { max-width: 100%; max-height: 100%; border-radius: 8px; }
.chat-input {
  flex: 1; min-width: 0; min-height: 32px; max-height: 120px; resize: none;
  border: 0; background: transparent; color: inherit; font: inherit;
  font-size: var(--dp-font-md); line-height: 1.6; padding: 6px 4px; outline: none;
}
.chat-input::placeholder { color: var(--dp-color-on-surface-variant); }
.chat-btn {
  flex: none; width: 36px; height: 36px; border: 0; border-radius: 50%; cursor: pointer;
  font: inherit; font-size: var(--dp-font-md); font-weight: 600;
  background: var(--dp-color-primary); color: var(--dp-color-on-primary);
}
.chat-btn:disabled {
  background: var(--dp-color-surface-container-highest);
  color: var(--dp-color-on-surface-variant); cursor: default;
}
.chat-btn.is-stop { background: var(--dp-color-on-surface); color: var(--dp-color-surface); }

.chat-foot {
  display: flex; justify-content: space-between; align-items: center; gap: 12px;
  padding: 8px 0 10px; font-size: var(--dp-font-xs); color: var(--dp-color-on-surface-variant);
}
.chat-clear {
  border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; padding: 0;
}
.chat-clear:hover, .chat-clear.is-armed { color: var(--dp-color-error); }
.chat-count { margin-left: auto; }
.chat-notice { color: var(--dp-color-error); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

@media (max-width: 759px) {
  .chat-side {
    position: absolute; top: 0; bottom: 0; left: 0; z-index: 3; display: none;
    background: var(--dp-color-surface);
  }
  .chat-side.is-open { display: flex; }
  .chat-drawer { display: block; }
  .chat-main { padding-top: 40px; }
}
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

const CONVERSATION_FULL = '会话太多了，删掉一些再新建'
const READ_FAILED = Symbol('read-failed')

/** 独立窗口里的对话本体 */
function mountChat(el, ctx) {
  const style = document.createElement('style')
  style.textContent = STYLE

  const shell = document.createElement('div')
  shell.className = 'chat-shell'

  const side = document.createElement('aside')
  side.className = 'chat-side'

  const sideHead = document.createElement('div')
  sideHead.className = 'chat-side-head'

  const newBtn = document.createElement('button')
  newBtn.type = 'button'
  newBtn.className = 'chat-new'
  newBtn.textContent = '+ 新对话'

  sideHead.append(newBtn)

  const listEl = document.createElement('div')
  listEl.className = 'chat-side-list'

  side.append(sideHead, listEl)

  const main = document.createElement('main')
  main.className = 'chat-main'

  const drawerBtn = document.createElement('button')
  drawerBtn.type = 'button'
  drawerBtn.className = 'chat-drawer'
  drawerBtn.textContent = '☰'
  drawerBtn.title = '会话列表'

  const logEl = document.createElement('div')
  logEl.className = 'chat-log'

  const emptyEl = document.createElement('p')
  emptyEl.className = 'chat-empty'
  emptyEl.textContent = '开始聊点什么吧'
  logEl.append(emptyEl)

  const hintEl = document.createElement('p')
  hintEl.className = 'chat-hint'
  hintEl.hidden = true

  const compose = document.createElement('div')
  compose.className = 'chat-compose'

  const stripEl = document.createElement('div')
  stripEl.className = 'chat-attach-strip'
  stripEl.hidden = true

  const composeRow = document.createElement('div')
  composeRow.className = 'chat-compose-row'

  const plusBtn = document.createElement('button')
  plusBtn.type = 'button'
  plusBtn.className = 'chat-plus'
  plusBtn.textContent = '+'
  plusBtn.title = '添加图片'

  const fileInput = document.createElement('input')
  fileInput.type = 'file'
  fileInput.accept = 'image/png,image/jpeg,image/webp,image/gif'
  fileInput.multiple = true
  fileInput.hidden = true

  const input = document.createElement('textarea')
  input.className = 'chat-input'
  input.placeholder = '说点什么…'
  input.rows = 1

  const sendBtn = document.createElement('button')
  sendBtn.type = 'button'
  sendBtn.className = 'chat-btn'
  sendBtn.textContent = '↑'

  composeRow.append(plusBtn, input, sendBtn)
  compose.append(stripEl, composeRow, fileInput)

  const lightbox = document.createElement('div')
  lightbox.className = 'chat-lightbox'
  lightbox.hidden = true

  const lightboxImg = document.createElement('img')
  lightboxImg.alt = ''
  lightbox.append(lightboxImg)

  const foot = document.createElement('div')
  foot.className = 'chat-foot'

  const delBtn = document.createElement('button')
  delBtn.type = 'button'
  delBtn.className = 'chat-clear'
  delBtn.textContent = '删除对话'

  const noticeEl = document.createElement('span')
  noticeEl.className = 'chat-notice'

  const countEl = document.createElement('span')
  countEl.className = 'chat-count'

  foot.append(delBtn, noticeEl, countEl)
  main.append(drawerBtn, logEl, hintEl, compose, foot)
  shell.append(side, main, lightbox)
  el.append(style, shell)

  let index = []
  let currentId = null
  let history = []
  let busy = false
  let loading = true
  let readFailed = false
  let stopRequested = false
  let disposed = false
  /** 待发附件：{ name, mime, url, dataUrl } */
  let attachments = []
  /** 本窗口读到过字节的图，键是宿主给的文件名 */
  const dataUrls = new Map()

  /** 读会话、读索引期间一律不许动：否则发送会用空历史覆盖存储 */
  const locked = () => busy || loading || readFailed

  const nextId = () => crypto.randomUUID()

  const setNotice = (text) => {
    noticeEl.textContent = text
  }

  const syncCount = () => {
    const images = countImages(history)
    countEl.textContent = images > 0 ? `${history.length} 条 · 图 ${images} 张` : `${history.length} 条`
  }

  const syncSend = () => {
    sendBtn.textContent = busy ? '■' : '↑'
    sendBtn.classList.toggle('is-stop', busy)
    sendBtn.title = busy ? '停止' : '发送'
    sendBtn.disabled = busy ? false : locked() || !canSend(input.value, false, attachments.length)
    plusBtn.disabled = locked() || attachments.length >= MAX_IMAGES
  }

  const scrollToBottom = () => {
    logEl.scrollTop = logEl.scrollHeight
  }

  const openLightbox = (src) => {
    lightboxImg.src = src
    lightbox.hidden = false
  }

  const closeLightbox = () => {
    lightbox.hidden = true
    lightboxImg.removeAttribute('src')
  }

  const appendBubble = (role, content, images) => {
    const row = document.createElement('div')
    row.className = `chat-row is-${role}`
    const bubble = document.createElement('div')
    bubble.className = 'chat-bubble'

    if (Array.isArray(images) && images.length > 0) {
      const thumbs = document.createElement('div')
      thumbs.className = 'chat-thumbs'
      images.forEach((image) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'chat-thumb'
        const img = document.createElement('img')
        img.src = ctx.services.files.url(image.name)
        img.alt = ''
        button.append(img)
        button.addEventListener('click', () => openLightbox(img.src))
        thumbs.append(button)
      })
      bubble.append(thumbs)
    }

    if (content !== '') {
      const text = document.createElement('div')
      text.className = 'chat-text'
      text.textContent = content
      bubble.append(text)
    }

    row.append(bubble)
    logEl.append(row)
    return bubble
  }

  const blobToDataUrl = (blob) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
      reader.onerror = () => reject(reader.error || new Error('读取图片失败'))
      reader.readAsDataURL(blob)
    })

  /** 长边压到 1280 以内：原图 base64 后动辄几 MB，每轮重传会把额度吃光 */
  const compressImage = async (file) => {
    try {
      const bitmap = await createImageBitmap(file)
      const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
      const width = Math.max(1, Math.round(bitmap.width * scale))
      const height = Math.max(1, Math.round(bitmap.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const painter = canvas.getContext('2d')
      if (!painter) throw new Error('没有画布')
      // JPEG 没有透明通道：先铺一层白，免得截图里的透明区域变成黑块
      painter.fillStyle = '#ffffff'
      painter.fillRect(0, 0, width, height)
      painter.drawImage(bitmap, 0, 0, width, height)
      if (typeof bitmap.close === 'function') bitmap.close()
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
      return blob ?? file
    } catch (err) {
      ctx.log.warn('压缩图片失败，改用原图', err)
      return file
    }
  }

  const renderAttachments = () => {
    stripEl.replaceChildren(
      ...attachments.map((entry) => {
        const box = document.createElement('div')
        box.className = 'chat-attach'

        const img = document.createElement('img')
        img.src = entry.url
        img.alt = ''

        const del = document.createElement('button')
        del.type = 'button'
        del.className = 'chat-attach-del'
        del.textContent = '×'
        del.title = '移除'
        del.addEventListener('click', () => {
          // 这张图还没进任何历史，直接删文件，别让它变成孤儿
          attachments = attachments.filter((item) => item.name !== entry.name)
          dataUrls.delete(entry.name)
          ctx.services.files.remove(entry.name).catch((err) => ctx.log.warn('删除未发送的图片失败', err))
          renderAttachments()
          syncSend()
        })

        box.append(img, del)
        return box
      })
    )
    stripEl.hidden = attachments.length === 0
    syncSend()
  }

  const showHint = (text) => {
    hintEl.textContent = text
    hintEl.hidden = false
  }

  const addFiles = async (files) => {
    for (const file of Array.from(files || [])) {
      if (disposed || locked()) return
      const reason = checkImage(file, attachments.length)
      if (reason) {
        showHint(imageIssueText(reason))
        continue
      }
      try {
        const blob = await compressImage(file)
        const saved = await ctx.services.files.save(blob, { ext: 'jpg' })
        const dataUrl = await blobToDataUrl(blob)
        if (disposed) return
        attachments.push({ name: saved.name, mime: saved.mime, url: saved.url, dataUrl })
        dataUrls.set(saved.name, dataUrl)
      } catch (err) {
        ctx.log.warn('添加图片失败', err)
        showHint('这张图加不进来')
      }
    }
    if (disposed) return
    renderAttachments()
    syncSend()
  }

  /** 关窗重开后把旧图的字节读回来：asset 协议不通就算了，按纯文字发 */
  const prefillImages = async (messages) => {
    const names = []
    imagesOfConversation(messages).forEach((name) => {
      if (!dataUrls.has(name) && !names.includes(name)) names.push(name)
    })
    if (names.length === 0) return

    let failed = false
    for (const name of names) {
      try {
        const response = await fetch(ctx.services.files.url(name))
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const blob = await response.blob()
        const dataUrl = await blobToDataUrl(blob)
        if (disposed) return
        if (dataUrl !== '') dataUrls.set(name, dataUrl)
      } catch (err) {
        failed = true
        ctx.log.warn('读回图片字节失败', err)
      }
    }
    if (!disposed && failed) showHint('此前的图片仅供查看，继续追问时模型看不到它们。')
  }

  const renderLog = () => {
    logEl.replaceChildren(emptyEl)
    if (history.length === 0) return
    emptyEl.remove()
    history.forEach((message) => appendBubble(message.role, message.content, message.images))
    scrollToBottom()
  }

  const persistIndex = () => {
    ctx.services.storage.set('conversations', index).catch((err) => {
      setNotice(storageErrorText(err))
      ctx.log.warn('保存会话列表失败', err)
    })
  }

  /** 写正文 + 更新索引：撞上 1MB 总额时提示，但内存里的当前会话不动 */
  const persistConversation = () => {
    if (!currentId) return
    const id = currentId
    // 历史被 HISTORY_LIMIT 裁掉后，掉出去的消息里的图片会变成孤儿文件
    const names = imagesOfConversation(history)
    const previous = findConversation(index, id)
    const stale = (previous && Array.isArray(previous.files) ? previous.files : []).filter(
      (name) => !names.includes(name)
    )
    stale.forEach((name) => {
      ctx.services.files.remove(name).catch((err) => ctx.log.warn('删除旧图失败', err))
    })
    index = setConversationFiles(touchConversation(index, id, Date.now()), id, names)
    ctx.services.storage.set(`conv:${id}`, history).catch((err) => {
      setNotice(storageErrorText(err))
      ctx.log.warn('保存聊天记录失败', err)
    })
    persistIndex()
    syncSide()
  }

  let armedTimers = new Set()
  let armedButtons = new Set()

  const resetArmed = (button) => {
    button.dataset.armed = ''
    button.classList.remove('is-armed')
    button.textContent = button === delBtn ? '删除对话' : '×'
  }

  /** 任何一处新确认都要把别的按钮复原：否则会留下「点一次就删」的按钮 */
  const disarm = () => {
    armedTimers.forEach((timer) => clearTimeout(timer))
    armedTimers = new Set()
    armedButtons.forEach(resetArmed)
    armedButtons = new Set()
  }

  /** 两次点击才删：第一次把按钮改成「确认删除？」，3 秒不动复原 */
  const armDelete = (button, action) => {
    if (locked()) return
    if (button.dataset.armed === '1') {
      disarm()
      action()
      return
    }
    disarm()
    button.dataset.armed = '1'
    armedButtons.add(button)
    button.textContent = '确认删除？'
    button.classList.add('is-armed')
    const timer = setTimeout(() => {
      resetArmed(button)
      armedButtons.delete(button)
      armedTimers.delete(timer)
    }, 3000)
    armedTimers.add(timer)
  }

  const startRename = (item, titleEl) => {
    if (locked()) return
    const rename = document.createElement('input')
    rename.className = 'chat-rename'
    rename.value = item.title
    titleEl.replaceWith(rename)
    rename.focus()
    rename.select()

    let done = false
    const finish = (save) => {
      if (done) return
      done = true
      if (save && rename.value !== item.title) {
        index = renameConversation(index, item.id, rename.value)
        persistIndex()
      }
      syncSide()
    }
    rename.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        finish(true)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        finish(false)
      }
    })
    rename.addEventListener('blur', () => finish(true))
  }

  const deleteConversation = (id) => {
    if (!currentId || locked()) return
    const target = findConversation(index, id)
    // 索引里记的文件名 + 当前会话里还看得到的图，两份合起来才算全
    const names = new Set(target && Array.isArray(target.files) ? target.files : [])
    if (id === currentId) imagesOfConversation(history).forEach((name) => names.add(name))
    names.forEach((name) => {
      ctx.services.files.remove(name).catch((err) => ctx.log.warn('删除图片失败', err))
    })

    index = removeConversation(index, id)
    persistIndex()
    ctx.services.storage.remove(`conv:${id}`).catch((err) => {
      ctx.log.warn('删除会话失败', err)
    })

    if (currentId === id) {
      const next = index[0]
      if (next) {
        currentId = next.id
      } else {
        const fresh = newConversation(nextId(), Date.now())
        index = addConversation(index, fresh) ?? [fresh]
        currentId = fresh.id
        ctx.services.storage.set(`conv:${currentId}`, []).catch(() => undefined)
        persistIndex()
      }
      history = []
      renderLog()
      void loadCurrent()
    }
    syncSide()
    syncCount()
    setNotice('')
  }

  const buildItem = (item) => {
    const row = document.createElement('div')
    row.className = `chat-side-item${item.id === currentId ? ' is-active' : ''}`

    const titleEl = document.createElement('span')
    titleEl.className = 'chat-side-item-title'
    titleEl.textContent = item.title
    titleEl.title = item.title

    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'chat-side-item-del'
    del.textContent = '×'
    del.title = '删除对话'

    row.append(titleEl, del)

    row.addEventListener('click', () => openConversation(item.id))
    titleEl.addEventListener('dblclick', (event) => {
      event.stopPropagation()
      startRename(item, titleEl)
    })
    del.addEventListener('click', (event) => {
      event.stopPropagation()
      armDelete(del, () => deleteConversation(item.id))
    })
    return row
  }

  function syncSide() {
    newBtn.disabled = locked() || index.length >= CONVERSATION_LIMIT
    newBtn.title = index.length >= CONVERSATION_LIMIT ? CONVERSATION_FULL : '新对话'
    delBtn.disabled = locked()
    listEl.replaceChildren(...index.map(buildItem))
  }

  async function loadCurrent() {
    if (!currentId) return
    const id = currentId
    loading = true
    readFailed = false
    syncSend()
    syncSide()
    const raw = await ctx.services.storage.get(`conv:${id}`).catch((err) => {
      ctx.log.warn('读取聊天记录失败', err)
      return READ_FAILED
    })
    if (disposed || id !== currentId) return
    if (raw === READ_FAILED) {
      // 读不出来就当空会话继续发，会把原记录覆盖掉：锁住，让用户重试
      loading = false
      readFailed = true
      history = []
      renderLog()
      syncCount()
      syncSend()
      syncSide()
      showHint('这段对话读不出来，重新点一下左边的会话再试')
      return
    }
    history = loadHistory(raw)
    loading = false
    renderLog()
    syncCount()
    syncSend()
    syncSide()
    void prefillImages(history)
  }

  function openConversation(id) {
    // 读失败的会话允许再点一次重试，也允许切走：否则用户会被卡死在这一个会话里
    if (busy || loading || (id === currentId && !readFailed)) {
      side.classList.remove('is-open')
      return
    }
    currentId = id
    history = []
    readFailed = false
    renderLog()
    syncCount()
    syncSide()
    setNotice('')
    side.classList.remove('is-open')
    void loadCurrent()
  }

  const createConversation = () => {
    if (busy || loading) return
    const fresh = newConversation(nextId(), Date.now())
    const next = addConversation(index, fresh)
    if (!next) {
      setNotice(CONVERSATION_FULL)
      syncSide()
      return
    }
    index = next
    currentId = fresh.id
    history = []
    readFailed = false
    persistIndex()
    ctx.services.storage.set(`conv:${fresh.id}`, []).catch((err) => {
      setNotice(storageErrorText(err))
    })
    renderLog()
    syncCount()
    syncSide()
    syncSend()
    setNotice('')
    side.classList.remove('is-open')
    input.focus()
  }

  const send = async () => {
    const text = input.value.trim()
    if (locked() || !canSend(text, busy, attachments.length)) return

    const images = attachments.map(({ name, mime }) => ({ name, mime }))
    const message =
      images.length > 0 ? { role: 'user', content: text, images } : { role: 'user', content: text }

    // 请求要在把这条用户消息塞进历史**之前**拼：buildRequest 自己会追加
    attachments.forEach((item) => dataUrls.set(item.name, item.dataUrl))
    const messages = buildRequest(history, message, Object.fromEntries(dataUrls))

    input.value = ''
    // 图已经落在用户消息里了，附件条留空：留着再点发送会把同一张图算两次
    attachments = []
    renderAttachments()
    hintEl.hidden = true
    hintEl.textContent = ''
    busy = true
    stopRequested = false
    syncSend()
    syncSide()

    if (emptyEl.parentNode) emptyEl.remove()
    // 用户消息立刻落盘：即使这一轮出错或窗口被关，重开也能看到自己说过什么
    history = pushMessage(history, message)
    appendBubble('user', text, images)
    syncCount()
    // 第一条消息决定会话标题，之后用户改过的名字不再被覆盖
    const conversation = findConversation(index, currentId)
    const titled = conversation ? nextTitle(conversation.title, message) : null
    if (titled) index = renameConversation(index, currentId, titled)
    persistConversation()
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
      syncSide()
      // 出错的这一轮不写 assistant：错误气泡不是模型说的话。
      // 「（已停止）」只做界面提示，不能混进历史被当成模型输出再发出去。
      if (!failed && answer !== '') {
        history = pushMessage(history, { role: 'assistant', content: answer })
        syncCount()
        persistConversation()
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

  const onDeleteClick = () => {
    if (!currentId) return
    armDelete(delBtn, () => deleteConversation(currentId))
  }

  const onKeydown = (event) => {
    // 中文输入法用 Enter 上屏候选词：那不是发送
    if (event.isComposing || event.keyCode === 229) return
    if (event.key !== 'Enter' || event.shiftKey) return
    event.preventDefault()
    if (busy) return
    void send()
  }

  const onDrawerClick = () => {
    side.classList.toggle('is-open')
  }

  const init = async () => {
    const rawIndex = await ctx.services.storage
      .get('conversations')
      .catch((err) => {
        ctx.log.warn('读取会话列表失败', err)
        return undefined
      })
    if (disposed) return

    let next = loadConversations(rawIndex)

    if (next.length === 0) {
      const legacy = await ctx.services.storage.get('history').catch(() => undefined)
      if (disposed) return
      const migrated = migrateLegacy(next, legacy, nextId(), Date.now())
      if (migrated) {
        next = [migrated.conversation]
        // 先落正文、再落索引、最后才删旧键：任一步失败都留着旧数据，下次重试
        try {
          await ctx.services.storage.set(`conv:${migrated.conversation.id}`, migrated.messages)
          await ctx.services.storage.set('conversations', next)
          await ctx.services.storage.remove('history')
        } catch (err) {
          setNotice(storageErrorText(err))
          ctx.log.warn('迁移旧对话失败', err)
        }
      }
    }

    if (next.length === 0) {
      const fresh = newConversation(nextId(), Date.now())
      next = [fresh]
      persistIndexFor(next)
      ctx.services.storage.set(`conv:${fresh.id}`, []).catch((err) => {
        setNotice(storageErrorText(err))
      })
    }

    if (disposed) return
    index = next
    currentId = (findConversation(index, currentId) || index[0]).id
    await loadCurrent()
  }

  /** init 阶段 index 还没落到模块变量上，单独写一次 */
  function persistIndexFor(list) {
    ctx.services.storage.set('conversations', list).catch((err) => {
      ctx.log.warn('保存会话列表失败', err)
    })
  }

  const onPlusClick = () => {
    fileInput.click()
  }

  const onFileChange = () => {
    const files = Array.from(fileInput.files || [])
    // 清空才能再次选同一张图
    fileInput.value = ''
    void addFiles(files)
  }

  const onPaste = (event) => {
    const files = Array.from(event.clipboardData?.files || []).filter((file) =>
      String(file.type).startsWith('image/')
    )
    if (files.length === 0) return
    event.preventDefault()
    void addFiles(files)
  }

  const onDragOver = (event) => {
    const types = Array.from(event.dataTransfer?.types || [])
    if (!types.includes('Files')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }

  const onDrop = (event) => {
    const files = Array.from(event.dataTransfer?.files || [])
    if (files.length === 0) return
    event.preventDefault()
    void addFiles(files)
  }

  const onEsc = (event) => {
    if (event.key !== 'Escape' || lightbox.hidden) return
    event.preventDefault()
    closeLightbox()
  }

  newBtn.addEventListener('click', createConversation)
  delBtn.addEventListener('click', onDeleteClick)
  sendBtn.addEventListener('click', onSendClick)
  drawerBtn.addEventListener('click', onDrawerClick)
  plusBtn.addEventListener('click', onPlusClick)
  fileInput.addEventListener('change', onFileChange)
  lightbox.addEventListener('click', closeLightbox)
  shell.addEventListener('paste', onPaste)
  shell.addEventListener('dragover', onDragOver)
  shell.addEventListener('drop', onDrop)
  document.addEventListener('keydown', onEsc)
  input.addEventListener('input', syncSend)
  input.addEventListener('keydown', onKeydown)

  syncSide()
  syncSend()
  void init()

  return () => {
    // 关窗口时请求必须停：开着循环会一直读到流结束，继续花用户的钱
    disposed = true
    stopRequested = true
    disarm()
    // 还没发出去的附件也落过盘了，关窗时一并回收
    attachments.forEach((entry) => {
      ctx.services.files.remove(entry.name).catch(() => undefined)
    })
    attachments = []
    newBtn.removeEventListener('click', createConversation)
    delBtn.removeEventListener('click', onDeleteClick)
    sendBtn.removeEventListener('click', onSendClick)
    drawerBtn.removeEventListener('click', onDrawerClick)
    plusBtn.removeEventListener('click', onPlusClick)
    fileInput.removeEventListener('change', onFileChange)
    lightbox.removeEventListener('click', closeLightbox)
    shell.removeEventListener('paste', onPaste)
    shell.removeEventListener('dragover', onDragOver)
    shell.removeEventListener('drop', onDrop)
    document.removeEventListener('keydown', onEsc)
    input.removeEventListener('input', syncSend)
    input.removeEventListener('keydown', onKeydown)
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
