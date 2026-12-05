import { reactive } from 'vue'
import {
  CONTEXT_OPTIONS,
  DEFAULT_ASSISTANT,
  DEFAULT_ASSISTANT_ID,
  DEFAULT_CONTEXT_MESSAGES,
  THINKING_LABELS,
  addConversation,
  applyModelDefaults,
  buildRequest,
  canSend,
  checkImage,
  errorText,
  expandErrorText,
  findAssistant,
  findConversation,
  imagesOfConversation,
  imageIssueText,
  addAssistant,
  loadAssistants,
  loadConversations,
  loadHistory,
  migrateLegacy,
  newConversation,
  nextTitle,
  pushMessage,
  removeAssistant,
  removeConversation as removeFromIndex,
  renameConversation,
  setConversationFiles,
  storageErrorText,
  touchConversation,
  updateAssistant,
  updateConversationSettings,
} from './chat-core.js'
import { blobToDataUrl, compressImage } from './images.js'

/** foot 上「删除对话」按钮的二次确认键，与会话 id 区分开 */
export const CURRENT_ARM = '__current__'

const READ_FAILED = Symbol('read-failed')
const CONVERSATION_FULL = '会话太多了，删掉一些再新建'

/** 按挂载实例的 store 工厂：宿主允许同一卡片开多个实例窗口，
 *  所有可变状态都闭在本次调用里，模块级只有常量与函数声明 */
export function useChat(ctx) {
  let disposed = false
  let stopRequested = false
  let armedTimer = null
  /** 本窗口读到过字节的图，键是宿主给的文件名；非响应式 */
  const dataUrls = new Map()

  const chat = reactive({
    index: [],
    currentId: null,
    history: [],
    draft: '',
    attachments: [],
    busy: false,
    loading: true,
    readFailed: false,
    /** 流式/停止/错误气泡：{ kind: 'streaming'|'stopped'|'error', text }；null = 没有 */
    tail: null,
    notice: '',
    hint: '',
    sideOpen: false,
    armedId: '',
    renamingId: '',
    lightboxSrc: '',
    entryNote: '',
    assistants: [],
    currentAssistantId: DEFAULT_ASSISTANT_ID,
    assistantPanelOpen: false,
    assistantMenuOpen: false,
    /** 宿主给的可选模型；空数组时插件按「没配」处理 */
    models: [],
    modelsError: '',
  })

  const nextId = () => crypto.randomUUID()

  // 模型列表读不到不能挡住聊天：错误写进 modelsError，由界面决定怎么提示
  async function loadModels() {
    try {
      const list = await ctx.services.llm.listModels()
      if (disposed) return
      if (!Array.isArray(list)) throw new Error('模型列表格式不对')
      chat.models = list
      chat.modelsError = ''
    } catch (err) {
      if (disposed) return
      chat.models = []
      chat.modelsError = errorText(err && err.code, err && err.message)
      ctx.log.warn('读取模型列表失败', err)
    }
  }

  function currentModel() {
    const conversation = findConversation(chat.index, chat.currentId)
    const wanted = conversation?.modelId
    return (
      chat.models.find((model) => model.id === wanted) ??
      chat.models.find((model) => model.active) ??
      chat.models[0] ??
      null
    )
  }

  /** 能力表里没有的档位一律当 off：模型被换掉后旧会话不能带着不支持的参数发出去 */
  function currentThinking() {
    const conversation = findConversation(chat.index, chat.currentId)
    const allowed = currentModel()?.capabilities?.thinking
    const value = conversation?.thinking
    if (typeof value === 'string' && Array.isArray(allowed) && allowed.includes(value)) return value
    return 'off'
  }

  function currentContext() {
    const conversation = findConversation(chat.index, chat.currentId)
    const value = conversation?.contextMessages
    return CONTEXT_OPTIONS.includes(value) ? value : DEFAULT_CONTEXT_MESSAGES
  }

  function activeModelId() {
    const model = chat.models.find((candidate) => candidate.active) ?? chat.models[0]
    return model ? model.id : undefined
  }

  /** 新建会话带上当前使用中的模型与默认设置 */
  function freshConversationOptions() {
    return {
      modelId: activeModelId(),
      thinking: 'off',
      contextMessages: DEFAULT_CONTEXT_MESSAGES,
    }
  }

  function saveConversationSettings(patch) {
    if (!chat.currentId) return
    chat.index = updateConversationSettings(chat.index, chat.currentId, patch)
    persistIndex()
  }

  function setModel(id) {
    if (!chat.models.some((model) => model.id === id)) return
    chat.index = applyModelDefaults(
      updateConversationSettings(chat.index, chat.currentId, { modelId: id }),
      chat.models
    )
    persistIndex()
  }

  function setThinking(level) {
    const allowed = currentModel()?.capabilities?.thinking
    if (!Array.isArray(allowed) || !allowed.includes(level)) return
    saveConversationSettings({ thinking: level })
  }

  function setContext(count) {
    if (!CONTEXT_OPTIONS.includes(count)) return
    saveConversationSettings({ contextMessages: count })
  }

  function thinkingChoices() {
    const model = currentModel()
    const allowed = model?.capabilities?.thinking
    const values =
      Array.isArray(allowed) && allowed.length > 0 ? allowed : ['off']
    return values.map((value) => ({ value, label: THINKING_LABELS[value] ?? value }))
  }

  function contextChoices() {
    return CONTEXT_OPTIONS.map((value) => ({
      value,
      label:
        value === 0 ? '不带历史' : value === DEFAULT_CONTEXT_MESSAGES ? '全部' : `最近 ${value} 条`,
    }))
  }

  function contextDisabled() {
    const model = currentModel()
    return !model || model.capabilities?.context === false
  }

  // 旧 635：读会话、读索引期间一律不许动，否则发送会用空历史覆盖存储
  function locked() {
    return chat.busy || chat.loading || chat.readFailed
  }

  // 旧 833-838 / 1226-1230：init 阶段 index 还没落到状态上，允许显式传列表
  function persistIndex(list = chat.index, notify = true) {
    ctx.services.storage.set('conversations', list).catch((err) => {
      if (notify) chat.notice = storageErrorText(err)
      ctx.log.warn('保存会话列表失败', err)
    })
  }

  // 旧 840-860：写正文 + 更新索引；撞上 1MB 总额时提示，内存里的当前会话不动。
  // 历史被裁掉后，掉出去的消息里的图片会变成孤儿文件，先回收
  function persistConversation() {
    if (!chat.currentId) return
    const id = chat.currentId
    const names = imagesOfConversation(chat.history)
    const previous = findConversation(chat.index, id)
    const stale = (previous && Array.isArray(previous.files) ? previous.files : []).filter(
      (name) => !names.includes(name)
    )
    stale.forEach((name) => {
      ctx.services.files.remove(name).catch((err) => ctx.log.warn('删除旧图失败', err))
    })
    chat.index = setConversationFiles(touchConversation(chat.index, id, Date.now()), id, names)
    ctx.services.storage.set(`conv:${id}`, chat.history).catch((err) => {
      chat.notice = storageErrorText(err)
      ctx.log.warn('保存聊天记录失败', err)
    })
    persistIndex()
  }

  // 旧 801-823：关窗重开后把旧图的字节读回来；asset 协议不通就算了，按纯文字发
  async function prefillImages(messages) {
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
    if (!disposed && failed) chat.hint = '此前的图片仅供查看，继续追问时模型看不到它们。'
  }

  // 旧 1003-1034：读不出来就当空会话继续发会把原记录覆盖掉——锁住，让用户重试
  async function loadCurrent() {
    if (!chat.currentId) return
    const id = chat.currentId
    chat.loading = true
    chat.readFailed = false
    const raw = await ctx.services.storage.get(`conv:${id}`).catch((err) => {
      ctx.log.warn('读取聊天记录失败', err)
      return READ_FAILED
    })
    if (disposed || id !== chat.currentId) return
    if (raw === READ_FAILED) {
      chat.loading = false
      chat.readFailed = true
      chat.history = []
      chat.tail = null
      chat.hint = '这段对话读不出来，重新点一下左边的会话再试'
      return
    }
    chat.history = loadHistory(raw)
    chat.loading = false
    void prefillImages(chat.history)
  }

  // 旧 1181-1223：读助理 → 读索引 → 迁移旧版单会话 → 空则首建 → 落当前会话与助理
  async function init() {
    await loadModels()
    if (disposed) return
    const rawAssistants = await ctx.services.storage.get('assistants').catch((err) => {
      ctx.log.warn('读取助理列表失败', err)
      return undefined
    })
    if (disposed) return
    chat.assistants = loadAssistants(rawAssistants)

    const rawIndex = await ctx.services.storage.get('conversations').catch((err) => {
      ctx.log.warn('读取会话列表失败', err)
      return undefined
    })
    if (disposed) return

    let next = loadConversations(
      rawIndex,
      chat.assistants.map((a) => a.id)
    )

    if (next.length === 0) {
      const legacy = await ctx.services.storage.get('history').catch(() => undefined)
      if (disposed) return
      const migrated = migrateLegacy(next, legacy, nextId(), Date.now())
      if (migrated) {
        // 迁出的会话不经 loadConversations 归一化，这里手动挂到默认助理
        next = [{ ...migrated.conversation, assistantId: DEFAULT_ASSISTANT_ID }]
        // 先落正文、再落索引、最后才删旧键：任一步失败都留着旧数据，下次重试
        try {
          await ctx.services.storage.set(`conv:${migrated.conversation.id}`, migrated.messages)
          await ctx.services.storage.set('conversations', next)
          await ctx.services.storage.remove('history')
        } catch (err) {
          chat.notice = storageErrorText(err)
          ctx.log.warn('迁移旧对话失败', err)
        }
      }
    }

    if (next.length === 0) {
      const fresh = newConversation(
        nextId(),
        Date.now(),
        chat.currentAssistantId,
        freshConversationOptions()
      )
      next = [fresh]
      persistIndex(next, false)
      ctx.services.storage.set(`conv:${fresh.id}`, []).catch((err) => {
        chat.notice = storageErrorText(err)
      })
    }

    next = applyModelDefaults(next, chat.models)

    if (disposed) return
    chat.index = next
    chat.currentId = (findConversation(chat.index, chat.currentId) || chat.index[0]).id
    // 选中助理跟随最近用过的会话，不单独落盘
    chat.currentAssistantId = findConversation(chat.index, chat.currentId)?.assistantId ?? DEFAULT_ASSISTANT_ID
    await loadCurrent()
  }

  // 助理切换下拉与管理面板共用
  function currentAssistant() {
    return findAssistant(chat.assistants, chat.currentAssistantId) ?? { ...DEFAULT_ASSISTANT }
  }

  // 切助理跳到它最近的会话；一个没有就自动新建（否则发送会把新助理的
  // 提示词拼进旧助理的会话）。busy/loading 时只关菜单，不许切
  function switchAssistant(id) {
    chat.assistantMenuOpen = false
    if (chat.busy || chat.loading) return
    if (!findAssistant(chat.assistants, id)) return
    if (id === chat.currentAssistantId) return
    const previousAssistantId = chat.currentAssistantId
    chat.currentAssistantId = id
    chat.readFailed = false
    chat.tail = null
    const target = chat.index.find((c) => c.assistantId === id)
    if (target) {
      if (target.id === chat.currentId) return
      chat.currentId = target.id
      chat.history = []
      chat.notice = ''
      void loadCurrent()
    } else if (!createConversation()) {
      // 会话满等新建失败：回退助理选择，否则下一轮 send 会把新助理的
      // 提示词拼进旧助理的历史
      chat.currentAssistantId = previousAssistantId
    }
  }

  function toggleAssistantMenu() {
    chat.assistantMenuOpen = !chat.assistantMenuOpen
  }

  function closeAssistantMenu() {
    chat.assistantMenuOpen = false
  }

  function openAssistantPanel() {
    chat.assistantPanelOpen = true
  }

  function closeAssistantPanel() {
    chat.assistantPanelOpen = false
  }

  // 助理列表落盘：整表写（含 default 的编辑值），失败给 notice
  function persistAssistants() {
    ctx.services.storage
      .set('assistants', JSON.parse(JSON.stringify(chat.assistants)))
      .catch((err) => {
        chat.notice = storageErrorText(err)
        ctx.log.warn('保存助理列表失败', err)
      })
  }

  // 新建或编辑助理。avatarFile 存在时上传头像（预览在面板里走本地 dataUrl，
  // 保存时才落 files）；换头像回收旧文件。返回是否保存成功
  async function saveAssistant(patch, avatarFile) {
    const name = typeof patch?.name === 'string' ? patch.name.trim() : ''
    if (name === '') return false
    const prompt = typeof patch?.prompt === 'string' ? patch.prompt : ''
    let target = findAssistant(chat.assistants, patch?.id)
    if (!target) {
      const fresh = { id: nextId(), name, prompt, avatar: null }
      const next = addAssistant(chat.assistants, fresh)
      if (!next) {
        chat.notice = '助理太多了，删掉一些再新建'
        return false
      }
      chat.assistants = next
      target = fresh
    }
    if (avatarFile) {
      try {
        const blob = await compressImage(avatarFile, ctx.log)
        const saved = await ctx.services.files.save(blob, { ext: 'jpg' })
        const previousAvatar = typeof target.avatar === 'string' ? target.avatar : null
        chat.assistants = updateAssistant(chat.assistants, target.id, { avatar: saved.name })
        if (previousAvatar && previousAvatar !== saved.name) {
          ctx.services.files
            .remove(previousAvatar)
            .catch((err) => ctx.log.warn('删除旧头像失败', err))
        }
      } catch (err) {
        // 头像失败不拖累名称/提示词的保存
        ctx.log.warn('保存头像失败', err)
      }
    }
    chat.assistants = updateAssistant(chat.assistants, target.id, { name, prompt })
    persistAssistants()
    chat.assistantPanelOpen = false
    return true
  }

  // 删除助理：名下每个会话的图片（索引记的 + 当前历史里的）与正文一起回收，
  // 头像文件一并删；删的是当前助理则回到默认助理
  function removeAssistantById(id) {
    if (id === DEFAULT_ASSISTANT_ID) return
    const assistant = findAssistant(chat.assistants, id)
    if (!assistant) return
    chat.index
      .filter((c) => c.assistantId === id)
      .forEach((conv) => {
        const names = new Set(Array.isArray(conv.files) ? conv.files : [])
        if (conv.id === chat.currentId) {
          imagesOfConversation(chat.history).forEach((name) => names.add(name))
        }
        names.forEach((name) => {
          ctx.services.files.remove(name).catch((err) => ctx.log.warn('删除图片失败', err))
        })
        ctx.services.storage.remove(`conv:${conv.id}`).catch((err) => {
          ctx.log.warn('删除会话失败', err)
        })
      })
    if (typeof assistant.avatar === 'string') {
      ctx.services.files.remove(assistant.avatar).catch((err) => ctx.log.warn('删除头像失败', err))
    }
    chat.assistants = removeAssistant(chat.assistants, id)
    chat.index = chat.index.filter((c) => c.assistantId !== id)
    chat.armedId = ''
    persistIndex()
    persistAssistants()
    if (chat.currentAssistantId === id) {
      switchAssistant(DEFAULT_ASSISTANT_ID)
    }
  }

  // 旧 488-500：面板入口卡，失败原因写在卡片上
  function openWindow() {
    chat.entryNote = ''
    ctx
      .requestExpand({ title: '聊天' })
      .then((result) => {
        if (!result.ok) chat.entryNote = expandErrorText(result.reason)
      })
      .catch((err) => {
        chat.entryNote = '打开窗口失败'
        ctx.log.warn('打开聊天窗口失败', err)
      })
  }

  // 旧 1036-1051：读失败的会话允许再点一次重试，也允许切走
  function switchConversation(id) {
    if (chat.busy || chat.loading || (id === chat.currentId && !chat.readFailed)) {
      chat.sideOpen = false
      return
    }
    chat.currentId = id
    chat.history = []
    chat.readFailed = false
    chat.tail = null
    chat.notice = ''
    chat.sideOpen = false
    void loadCurrent()
  }

  // 旧 1053-1077：新会话挂当前助理；返回是否创建成功（供切助理回退判断）
  function createConversation() {
    if (chat.busy || chat.loading) return false
    const fresh = newConversation(
      nextId(),
      Date.now(),
      chat.currentAssistantId,
      freshConversationOptions()
    )
    const next = addConversation(chat.index, fresh)
    if (!next) {
      chat.notice = CONVERSATION_FULL
      return false
    }
    chat.index = next
    chat.currentId = fresh.id
    chat.history = []
    chat.readFailed = false
    chat.tail = null
    persistIndex()
    ctx.services.storage.set(`conv:${fresh.id}`, []).catch((err) => {
      chat.notice = storageErrorText(err)
    })
    chat.notice = ''
    chat.sideOpen = false
    return true
  }

  // 旧 931-965：删文件（索引记的 + 当前会话里看得到的）、迁 currentId、空则新建
  function removeConversation(id) {
    if (!chat.currentId || locked()) return
    const target = findConversation(chat.index, id)
    const names = new Set(target && Array.isArray(target.files) ? target.files : [])
    if (id === chat.currentId) imagesOfConversation(chat.history).forEach((name) => names.add(name))
    names.forEach((name) => {
      ctx.services.files.remove(name).catch((err) => ctx.log.warn('删除图片失败', err))
    })

    chat.index = removeFromIndex(chat.index, id)
    persistIndex()
    ctx.services.storage.remove(`conv:${id}`).catch((err) => {
      ctx.log.warn('删除会话失败', err)
    })

    if (chat.currentId === id) {
      const next = chat.index[0]
      if (next) {
        chat.currentId = next.id
      } else {
        const fresh = newConversation(
          nextId(),
          Date.now(),
          chat.currentAssistantId,
          freshConversationOptions()
        )
        chat.index = addConversation(chat.index, fresh) ?? [fresh]
        chat.currentId = fresh.id
        ctx.services.storage.set(`conv:${chat.currentId}`, []).catch(() => undefined)
        persistIndex()
      }
      chat.history = []
      chat.tail = null
      void loadCurrent()
    }
    chat.notice = ''
  }

  // 旧 909-928：Enter 保存、Esc 取消、blur 保存由组件侧触发
  function beginRename(id) {
    if (locked()) return
    chat.renamingId = id
  }

  function commitRename(id, value) {
    chat.index = renameConversation(chat.index, id, value)
    persistIndex()
    chat.renamingId = ''
  }

  function cancelRename() {
    chat.renamingId = ''
  }

  // 旧 879-898：两次点击才删；任何一处新确认都把别的复原
  function disarm() {
    if (armedTimer) {
      clearTimeout(armedTimer)
      armedTimer = null
    }
    chat.armedId = ''
  }

  function armDelete(key) {
    if (locked()) return
    if (chat.armedId === key) {
      disarm()
      if (key === CURRENT_ARM) {
        removeConversation(chat.currentId)
      } else if (typeof key === 'string' && key.startsWith('assist:')) {
        removeAssistantById(key.slice('assist:'.length))
      } else {
        removeConversation(key)
      }
      return
    }
    disarm()
    chat.armedId = key
    armedTimer = setTimeout(() => disarm(), 3000)
  }

  // 旧 753-760：这张图还没进任何历史，直接删文件，别让它变成孤儿
  function removeAttachment(name) {
    chat.attachments = chat.attachments.filter((item) => item.name !== name)
    dataUrls.delete(name)
    ctx.services.files.remove(name).catch((err) => ctx.log.warn('删除未发送的图片失败', err))
  }

  // 旧 775-798
  async function addFiles(files) {
    for (const file of Array.from(files || [])) {
      if (disposed || locked()) return
      const reason = checkImage(file, chat.attachments.length)
      if (reason) {
        chat.hint = imageIssueText(reason)
        continue
      }
      try {
        const blob = await compressImage(file, ctx.log)
        const saved = await ctx.services.files.save(blob, { ext: 'jpg' })
        const dataUrl = await blobToDataUrl(blob)
        if (disposed) return
        chat.attachments.push({ name: saved.name, mime: saved.mime, url: saved.url, dataUrl })
        dataUrls.set(saved.name, dataUrl)
      } catch (err) {
        ctx.log.warn('添加图片失败', err)
        chat.hint = '这张图加不进来'
      }
    }
  }

  // 旧 1079-1153。请求在把用户消息塞进历史之前拼：buildRequest 自己会追加。
  // 用户消息立刻落盘：即使这一轮出错或窗口被关，重开也能看到自己说过什么。
  // 停止/出错的部分回答按旧代码与规格入库（不带「（已停止）」后缀）
  async function send() {
    const text = chat.draft.trim()
    if (locked() || !canSend(text, chat.busy, chat.attachments.length)) return

    const images = chat.attachments.map(({ name, mime }) => ({ name, mime }))
    const message =
      images.length > 0 ? { role: 'user', content: text, images } : { role: 'user', content: text }

    chat.attachments.forEach((item) => dataUrls.set(item.name, item.dataUrl))
    const messages = buildRequest(chat.history, message, Object.fromEntries(dataUrls), chat.currentAssistant().prompt)

    chat.draft = ''
    chat.attachments = []
    chat.tail = null
    chat.hint = ''
    chat.busy = true
    stopRequested = false

    chat.history = pushMessage(chat.history, message)
    const conversation = findConversation(chat.index, chat.currentId)
    const titled = conversation ? nextTitle(conversation.title, message) : null
    if (titled) chat.index = renameConversation(chat.index, chat.currentId, titled)
    persistConversation()

    chat.tail = { kind: 'streaming', text: '' }

    let answer = ''
    let failed = false
    let stopped = false
    try {
      // 模型列表是开窗时读的快照：别的窗口删掉这条模型后，第一次必然拿 config 错误。
      // 刷新一次列表、回落到使用中的模型再发一次，别让用户对着「请先配置模型」发呆
      let refreshed = false
      for (;;) {
        const model = currentModel()
        const thinking = currentThinking()
        try {
          for await (const piece of ctx.services.llm.chat({
            messages,
            modelId: model ? model.id : undefined,
            // off 不传：诗酱之类不认这个参数的模型不该因为多一个字段报错
            thinking: thinking === 'off' ? undefined : thinking,
            contextMessages: currentContext(),
          })) {
            // 先看停止标志再拼接：否则点了停止还会多显示一段
            if (stopRequested) {
              stopped = true
              break
            }
            answer += piece
            chat.tail = { kind: 'streaming', text: answer }
          }
          break
        } catch (err) {
          const stale = model ? model.id : null
          if (!refreshed && answer === '' && !stopRequested && err && err.code === 'config') {
            refreshed = true
            await loadModels()
            if (disposed) break
            chat.index = applyModelDefaults(chat.index, chat.models)
            persistIndex()
            const fresh = currentModel()
            if (fresh && fresh.id !== stale) continue
          }
          throw err
        }
      }
      if (stopped) chat.tail = { kind: 'stopped', text: `${answer}（已停止）` }
    } catch (err) {
      failed = true
      chat.tail = { kind: 'error', text: errorText(err && err.code, err && err.message) }
      ctx.log.warn('聊天请求失败', err)
    } finally {
      chat.busy = false
      stopRequested = false
      // 答案一旦入历史，流式/停止气泡必须收起：history 与 tail 是两个渲染源，
      // 不收起同一份回复会显示两遍。停止只留指示，答案本体已在历史里。
      if (stopped) {
        chat.tail = { kind: 'stopped', text: '（已停止）' }
      } else if (!failed) {
        chat.tail = null
      }
      // 出错的这一轮不写 assistant：错误气泡不是模型说的话
      if (!failed && answer !== '') {
        chat.history = pushMessage(chat.history, { role: 'assistant', content: answer })
        persistConversation()
      }
      // 流正常结束却一个字都没有：说清楚，别让用户对着空气等
      if (!failed && !stopped && answer === '') chat.hint = '模型没有返回文字'
    }
  }

  // 旧 1155-1161
  function onSendClick() {
    if (chat.busy) {
      stopRequested = true
      return
    }
    void send()
  }

  function openLightbox(src) {
    chat.lightboxSrc = src
  }

  function closeLightbox() {
    chat.lightboxSrc = ''
  }

  function toggleSide() {
    chat.sideOpen = !chat.sideOpen
  }

  function closeSide() {
    chat.sideOpen = false
  }

  function fileUrl(name) {
    return ctx.services.files.url(name)
  }

  // 旧 1290-1299 的逻辑部分：关窗口时请求必须停——开着循环会一直读到流结束，
  // 继续花用户的钱；还没发出去的附件也落过盘了，一并回收。
  // DOM 监听器的摘除归各组件的 onBeforeUnmount
  function dispose() {
    disposed = true
    stopRequested = true
    disarm()
    chat.attachments.forEach((entry) => {
      ctx.services.files.remove(entry.name).catch(() => undefined)
    })
    chat.attachments = []
  }

  Object.assign(chat, {
    locked,
    init,
    loadModels,
    currentModel,
    currentThinking,
    currentContext,
    setModel,
    setThinking,
    setContext,
    thinkingChoices,
    contextChoices,
    contextDisabled,
    openWindow,
    currentAssistant,
    switchAssistant,
    toggleAssistantMenu,
    closeAssistantMenu,
    openAssistantPanel,
    closeAssistantPanel,
    saveAssistant,
    removeAssistantById,
    switchConversation,
    createConversation,
    removeConversation,
    beginRename,
    commitRename,
    cancelRename,
    armDelete,
    disarm,
    removeAttachment,
    addFiles,
    send,
    onSendClick,
    openLightbox,
    closeLightbox,
    toggleSide,
    closeSide,
    fileUrl,
    dispose,
  })

  return chat
}
