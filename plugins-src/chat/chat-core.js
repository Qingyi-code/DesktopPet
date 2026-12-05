// 聊天插件的纯逻辑：从旧版 plugins/com.desktoppet.chat/index.js 原样搬来，签名与实现都不改。
// 聊天：面板上是入口，点一下把对话搬到独立卡片窗口。
// 宿主只读 main 这一个文件并用 blob import 加载，所以这里不 import 任何东西，
// 也不依赖 Vue——全部用原生 DOM。

export const HISTORY_LIMIT = 40

/** 会话级三件套：用哪条模型、思考等级、带多少条历史 */
export const CONTEXT_OPTIONS = [0, 5, 10, 20, 40]
export const DEFAULT_CONTEXT_MESSAGES = 40
export const THINKING_LEVELS = ['off', 'low', 'medium', 'high']
/** 下拉里的中文标签；能力过滤在 useChat 里做 */
export const THINKING_LABELS = { off: '关', low: '低', medium: '中', high: '高' }

const isThinking = (value) => THINKING_LEVELS.includes(value)
const isContext = (value) => CONTEXT_OPTIONS.includes(value)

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

export function newConversation(id, now, assistantId = DEFAULT_ASSISTANT_ID, options = {}) {
  const conversation = {
    id,
    title: DEFAULT_TITLE,
    createdAt: now,
    updatedAt: now,
    assistantId,
    thinking: isThinking(options.thinking) ? options.thinking : 'off',
    contextMessages: isContext(options.contextMessages)
      ? options.contextMessages
      : DEFAULT_CONTEXT_MESSAGES,
  }
  if (typeof options.modelId === 'string' && options.modelId !== '') {
    conversation.modelId = options.modelId
  }
  return conversation
}

/** 存储里可能是手改过的旧数据：字段不全的项直接丢，别让侧栏崩。
 *  assistantIds 传入时，指向不存在助理的会话归回 default（级联删除中途
 *  写失败、手改数据留下的孤儿会话不再隐身占额度）；不传则不校验 */
export function loadConversations(raw, assistantIds = null) {
  if (!Array.isArray(raw)) return []
  const list = raw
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
    .map(({ id, title, createdAt, updatedAt, files, assistantId, modelId, thinking, contextMessages }) => {
      const keepFiles = Array.isArray(files)
        ? files.filter((name) => typeof name === 'string' && name !== '')
        : []
      const item = { id, title, createdAt, updatedAt }
      // 只记名字：用来在裁剪、删除会话时把对应文件一起删掉
      if (keepFiles.length > 0) item.files = keepFiles
      item.assistantId =
        typeof assistantId === 'string' && assistantId !== '' ? assistantId : DEFAULT_ASSISTANT_ID
      if (assistantIds && !assistantIds.includes(item.assistantId)) {
        item.assistantId = DEFAULT_ASSISTANT_ID
      }
      // 模型 id 只校验形状，是否还存在交给 applyModelDefaults（要等模型列表读回来）
      if (typeof modelId === 'string' && modelId !== '') item.modelId = modelId
      item.thinking = isThinking(thinking) ? thinking : 'off'
      item.contextMessages = isContext(contextMessages) ? contextMessages : DEFAULT_CONTEXT_MESSAGES
      return item
    })
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, CONVERSATION_LIMIT)
  return list
}

export function findConversation(list, id) {
  return list.find((item) => item.id === id) ?? null
}

/** 只改这三个会话级设置；`updatedAt` 是消息时间，不因为它变化 */
export function updateConversationSettings(list, id, patch = {}) {
  return list.map((item) => {
    if (item.id !== id) return item
    const next = { ...item }
    if (typeof patch?.modelId === 'string' && patch.modelId !== '') next.modelId = patch.modelId
    if (isThinking(patch?.thinking)) next.thinking = patch.thinking
    if (isContext(patch?.contextMessages)) next.contextMessages = patch.contextMessages
    return next
  })
}

/** 模型列表读回来以后校正每个会话：模型被删就落到使用中的，思考不被支持就关掉。
 *  `models` 为空（读失败 / 用户一个都没配）时不动 modelId——别把用户的选择抹掉 */
export function applyModelDefaults(list, models) {
  const available = Array.isArray(models) ? models : []
  return list.map((item) => {
    const next = { ...item }
    next.thinking = isThinking(next.thinking) ? next.thinking : 'off'
    next.contextMessages = isContext(next.contextMessages)
      ? next.contextMessages
      : DEFAULT_CONTEXT_MESSAGES
    if (available.length === 0) {
      next.thinking = 'off'
      return next
    }
    const model =
      available.find((candidate) => candidate.id === next.modelId) ??
      available.find((candidate) => candidate.active) ??
      available[0]
    next.modelId = model.id
    const allowed = Array.isArray(model.capabilities?.thinking) ? model.capabilities.thinking : []
    if (!allowed.includes(next.thinking)) next.thinking = 'off'
    return next
  })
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

/* ---------- 助理 ---------- */

/** 助理太多既翻不过来，也会把 1MB 存储额度吃光 */
export const ASSISTANT_LIMIT = 20
export const DEFAULT_ASSISTANT_ID = 'default'
/** 固定默认助理：不可删、不可改 id；名称/头像/提示词可编辑，编辑结果写入存储 */
export const DEFAULT_ASSISTANT = {
  id: DEFAULT_ASSISTANT_ID,
  name: '默认助理',
  prompt: SYSTEM_PROMPT,
  avatar: null,
}

/** 存储里可能是手改过的旧数据：字段不全的项直接丢，别让侧栏崩。
 *  avatar 只有字符串才保留，其他一律不给这个字段 */
function normalizeAssistant(item) {
  if (!item || typeof item !== 'object') return null
  if (typeof item.id !== 'string' || item.id === '') return null
  if (typeof item.name !== 'string' || item.name.trim() === '') return null
  if (typeof item.prompt !== 'string') return null
  const assistant = { id: item.id, name: item.name, prompt: item.prompt }
  if (typeof item.avatar === 'string' && item.avatar !== '') assistant.avatar = item.avatar
  return assistant
}

/** 读助理列表：default 强制在头部，存储里有它的条目就以存储值为准；
 *  总数截到 ASSISTANT_LIMIT，default 必留 */
export function loadAssistants(raw) {
  let storedDefault = null
  const others = []
  if (Array.isArray(raw)) {
    const seen = new Set()
    for (const item of raw) {
      const assistant = normalizeAssistant(item)
      if (!assistant || seen.has(assistant.id)) continue
      seen.add(assistant.id)
      if (assistant.id === DEFAULT_ASSISTANT_ID) storedDefault = assistant
      else others.push(assistant)
    }
  }
  // 存储里的 default 条目缺 avatar 时回退到内置值（名字/提示词以存储值为准）
  const head = storedDefault ? { ...DEFAULT_ASSISTANT, ...storedDefault } : { ...DEFAULT_ASSISTANT }
  return [head, ...others].slice(0, ASSISTANT_LIMIT)
}

export function findAssistant(list, id) {
  return list.find((item) => item.id === id) ?? null
}

/** 满了返回 null：由调用方挡住新建并说明原因，不静默丢旧的 */
export function addAssistant(list, assistant, limit = ASSISTANT_LIMIT) {
  if (list.length >= limit) return null
  return [...list, assistant]
}

/** 用户手打的名字原样保留（列表里靠 CSS 省略），名称/提示词空白才算没改；
 *  avatar 只收字符串或 null（null = 清除头像）；patch 里的 id 一律忽略 */
export function updateAssistant(list, id, patch) {
  const name = typeof patch?.name === 'string' && patch.name.trim() !== '' ? patch.name : null
  const prompt = typeof patch?.prompt === 'string' && patch.prompt.trim() !== '' ? patch.prompt : null
  const avatar =
    patch && (typeof patch.avatar === 'string' || patch.avatar === null) ? patch.avatar : undefined
  return list.map((item) => {
    if (item.id !== id) return item
    const next = { ...item }
    if (name !== null) next.name = name
    if (prompt !== null) next.prompt = prompt
    if (avatar !== undefined) next.avatar = avatar
    return next
  })
}

/** default 不可删：调用方挡住，这里原样返回 */
export function removeAssistant(list, id) {
  if (id === DEFAULT_ASSISTANT_ID) return list
  return list.filter((item) => item.id !== id)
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
 *  图片按「最近 3 条带图消息、共 8 张」裁剪，最新一条永远带图；
 *  systemPrompt 缺省用内置提示词，助理场景传当前助理的提示词 */
export function buildRequest(history, userMessage, dataUrls = {}, systemPrompt = SYSTEM_PROMPT) {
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

  return [{ role: 'system', content: systemPrompt }, ...out]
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
  'rate-limit': '请求次数用完了或太频繁，稍后再试',
  network: '网络不通，检查代理或接口地址',
  server: '模型服务出错',
  aborted: '已停止',
}

export function errorText(code, detail) {
  if (code === 'server' && typeof detail === 'string' && detail !== '') {
    return `模型服务出错：${detail}`
  }
  // 宿主的 config 原因很具体（关掉了开关 / 没有可用模型 / 没配 Key），
  // 一律让人去设置页会把已经配好的人指错方向
  if (code === 'config' && typeof detail === 'string' && detail !== '') {
    return `模型不可用：${detail}`
  }
  return ERROR_TEXT[code] ?? '出错了，稍后再试'
}

/** 开窗失败要按原因说人话，别把「创建失败」说成「不支持」 */
export function expandErrorText(reason) {
  if (reason === 'too-many-windows') return '窗口开太多了，关掉几个再试'
  if (reason === 'not-supported') return '这张卡不支持独立窗口'
  return '打开窗口失败'
}
