import { describe, it, expect } from 'vitest'
import {
  HISTORY_LIMIT,
  CONVERSATION_LIMIT,
  trimHistory,
  loadHistory,
  canSend,
  errorText,
  buildRequest,
  SYSTEM_PROMPT,
  pushMessage,
  shouldRestoreHistory,
  expandErrorText,
  titleFromText,
  newConversation,
  loadConversations,
  findConversation,
  addConversation,
  renameConversation,
  removeConversation,
  touchConversation,
  migrateLegacy,
  storageErrorText,
  MAX_IMAGES,
  MAX_IMAGE_BYTES,
  checkImage,
  imageIssueText,
  buildContent,
  imagesOfConversation,
  countImages,
  nextTitle,
  setConversationFiles,
  ASSISTANT_LIMIT,
  DEFAULT_ASSISTANT,
  loadAssistants,
  findAssistant,
  addAssistant,
  updateAssistant,
  removeAssistant,
} from '../../plugins-src/chat/chat-core.js'

const msg = (role: string, content: string) => ({ role, content })

type Conversation = { id: string; title: string; createdAt: number; updatedAt: number; files?: string[] }

/** 插件是 JS，导出没有类型；断言列表时统一在这里收窄 */
const ids = (list: Conversation[] | null) => (list ?? []).map((c) => c.id)

describe('trimHistory', () => {
  it('超过上限只留最近 40 条，且不改入参', () => {
    const long = Array.from({ length: 50 }, (_, i) =>
      msg(i % 2 === 0 ? 'user' : 'assistant', `m${i}`)
    )
    const kept = trimHistory(long)
    expect(kept).toHaveLength(HISTORY_LIMIT)
    expect(kept[kept.length - 1].content).toBe('m49')
    expect(long).toHaveLength(50)
  })

  it('裁剪后首条是 assistant 就丢掉它', () => {
    const list = [msg('user', 'a'), msg('assistant', 'b'), msg('user', 'c')]
    expect(trimHistory(list, 2)).toEqual([msg('user', 'c')])
  })
})

describe('loadHistory', () => {
  it('坏数据回落成空历史', () => {
    expect(loadHistory(null)).toEqual([])
    expect(loadHistory('oops')).toEqual([])
    expect(loadHistory({ a: 1 })).toEqual([])
  })

  it('丢掉 role 非法与 content 非字符串的项', () => {
    const raw = [
      msg('user', 'hi'),
      { role: 'robot', content: 'x' },
      { role: 'user', content: 42 },
      msg('assistant', 'yo'),
      null,
    ]
    expect(loadHistory(raw)).toEqual([msg('user', 'hi'), msg('assistant', 'yo')])
  })
})

describe('canSend', () => {
  it('空白与发送中都算不能发', () => {
    expect(canSend('', false)).toBe(false)
    expect(canSend('   ', false)).toBe(false)
    expect(canSend('hi', true)).toBe(false)
    expect(canSend('hi', false)).toBe(true)
  })
})

describe('errorText', () => {
  it('六种 code 都能给出可读提示', () => {
    expect(errorText('config')).toContain('设置')
    expect(errorText('auth')).toContain('Key')
    expect(errorText('rate-limit')).toContain('稍后再试')
    expect(errorText('network')).toContain('网络')
    expect(errorText('server')).toContain('模型服务')
    expect(errorText('aborted')).toContain('停止')
  })

  it('不认识的 code 也有兜底文案', () => {
    expect(errorText('weird').length).toBeGreaterThan(0)
  })
})

describe('buildRequest', () => {
  it('系统提示在前，新用户消息在最后，且不改入参', () => {
    const history = [msg('user', '早'), msg('assistant', '早呀')]
    const messages = buildRequest(history, { role: 'user', content: '在吗' })
    expect(messages[0]).toEqual({ role: 'system', content: SYSTEM_PROMPT })
    expect(messages[messages.length - 1]).toEqual({ role: 'user', content: '在吗' })
    expect(messages).toHaveLength(4)
    expect(history).toHaveLength(2)
  })
})

describe('trimHistory 的清洗', () => {
  it('连续多条前导 assistant 一起丢掉', () => {
    expect(
      trimHistory([msg('assistant', 'a'), msg('assistant', 'b'), msg('user', 'c')])
    ).toEqual([msg('user', 'c')])
  })
})

describe('pushMessage', () => {
  it('追加一条并保持上限，不改入参', () => {
    const base = Array.from({ length: HISTORY_LIMIT }, (_, i) => msg('user', `m${i}`))
    const next = pushMessage(base, msg('assistant', 'new'))
    expect(next).toHaveLength(HISTORY_LIMIT)
    expect(next[next.length - 1]).toEqual(msg('assistant', 'new'))
    expect(base).toHaveLength(HISTORY_LIMIT)
  })

  it('system 消息不进历史', () => {
    expect(pushMessage([msg('user', 'hi')], msg('system', 'x'))).toEqual([msg('user', 'hi')])
  })
})

describe('shouldRestoreHistory', () => {
  it('只有历史还空着且没在发送时才回填', () => {
    const saved = [msg('user', 'hi')]
    expect(shouldRestoreHistory(saved, 0, false)).toBe(true)
    expect(shouldRestoreHistory(saved, 1, false)).toBe(false)
    expect(shouldRestoreHistory(saved, 0, true)).toBe(false)
    expect(shouldRestoreHistory([], 0, false)).toBe(false)
  })
})

describe('expandErrorText', () => {
  it('三种 reason 各有说法', () => {
    expect(expandErrorText('too-many-windows')).toBe('窗口开太多了，关掉几个再试')
    expect(expandErrorText('not-supported')).toBe('这张卡不支持独立窗口')
    expect(expandErrorText('failed')).toBe('打开窗口失败')
  })
})

describe('titleFromText', () => {
  it('标题取前 16 字，空白给默认值', () => {
    expect(titleFromText('  这两张里哪个是柴犬？后面还有很多字  ')).toBe(
      '这两张里哪个是柴犬？后面还有很多…'
    )
    expect(titleFromText('   ')).toBe('新对话')
  })

  it('换行与连续空白压成一个空格', () => {
    expect(titleFromText('第一行\n\n第二行   结束')).toBe('第一行 第二行 结束')
  })
})

describe('addConversation', () => {
  it('满 30 个时拒绝新建', () => {
    const list = Array.from({ length: CONVERSATION_LIMIT }, (_, i) => newConversation(`c${i}`, i))
    expect(addConversation(list, newConversation('new', 99))).toBeNull()
    expect(addConversation(list.slice(0, CONVERSATION_LIMIT - 1), newConversation('new', 99))).toHaveLength(
      CONVERSATION_LIMIT
    )
  })

  it('新建的排在列表最前，且不改入参', () => {
    const list = [newConversation('a', 1)]
    const next = addConversation(list, newConversation('b', 2))
    expect(ids(next)).toEqual(['b', 'a'])
    expect(list).toHaveLength(1)
  })
})

describe('loadConversations', () => {
  it('丢掉缺字段与时间戳非数字的项', () => {
    const raw = [
      { id: 'a', title: '甲', createdAt: 1, updatedAt: 2 },
      { title: '缺 id', createdAt: 1, updatedAt: 2 },
      { id: 'b', title: '乙', createdAt: 'x', updatedAt: 2 },
      { id: 'c', title: '丙', createdAt: 1, updatedAt: 3 },
      null,
    ]
    expect(ids(loadConversations(raw))).toEqual(['c', 'a'])
  })

  it('按更新时间倒序，并截到上限', () => {
    const raw = Array.from({ length: 35 }, (_, i) => ({
      id: `c${i}`,
      title: `t${i}`,
      createdAt: i,
      updatedAt: i,
    }))
    const list = loadConversations(raw)
    expect(list).toHaveLength(CONVERSATION_LIMIT)
    expect(list[0].id).toBe('c34')
  })

  it('不是数组时给空列表', () => {
    expect(loadConversations(null)).toEqual([])
  })
})

describe('findConversation', () => {
  it('找不到返回 null', () => {
    expect(findConversation([newConversation('a', 1)], 'a').id).toBe('a')
    expect(findConversation([newConversation('a', 1)], 'z')).toBeNull()
  })
})

describe('renameConversation', () => {
  it('重命名空白时保留原名', () => {
    const list = [newConversation('a', 1)]
    expect(renameConversation(list, 'a', '  ')[0].title).toBe('新对话')
    expect(renameConversation(list, 'a', '柴犬照片')[0].title).toBe('柴犬照片')
  })

  it('id 不存在时原样返回', () => {
    const list = [newConversation('a', 1)]
    expect(renameConversation(list, 'z', 'x')).toEqual(list)
  })
})

describe('removeConversation', () => {
  it('删掉指定会话，不改入参', () => {
    const list = [newConversation('a', 1), newConversation('b', 2)]
    expect(ids(removeConversation(list, 'a'))).toEqual(['b'])
    expect(list).toHaveLength(2)
  })
})

describe('touchConversation', () => {
  it('更新时间并挪到最前', () => {
    const list = [newConversation('a', 1), newConversation('b', 2)]
    const next = touchConversation(list, 'a', 50)
    expect(next[0].id).toBe('a')
    expect(next[0].updatedAt).toBe(50)
    expect(list[0].id).toBe('a')
    expect(list[0].updatedAt).toBe(1)
  })
})

describe('migrateLegacy', () => {
  it('索引非空时不再迁移旧历史', () => {
    const raw = [{ role: 'user', content: 'hi' }]
    expect(migrateLegacy([newConversation('a', 1)], raw, 'b', 2)).toBeNull()
  })

  it('旧历史为空时没有可迁移的东西', () => {
    expect(migrateLegacy([], [], 'b', 2)).toBeNull()
    expect(migrateLegacy([], [{ role: 'robot', content: 'x' }], 'b', 2)).toBeNull()
  })

  it('旧历史迁移成一个标题为「以前的对话」的会话', () => {
    const out = migrateLegacy([], [{ role: 'user', content: '旧消息' }], 'b', 2)
    expect(out).not.toBeNull()
    expect(out?.conversation.title).toBe('以前的对话')
    expect(out?.conversation.id).toBe('b')
    expect(out?.messages).toHaveLength(1)
  })
})

describe('storageErrorText', () => {
  it('QUOTA_EXCEEDED 说的是存储满了', () => {
    expect(storageErrorText(new Error('QUOTA_EXCEEDED: key conv:x 超过 1048576 字节'))).toContain(
      '存储空间满了'
    )
    expect(storageErrorText(new Error('别的错'))).toContain('保存失败')
  })
})

describe('checkImage', () => {
  it('非图片类型、超过 10MB、超过 4 张各自报不同原因', () => {
    expect(checkImage({ type: 'application/pdf', size: 10 }, 0)).toBe('type')
    expect(checkImage({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 }, 0)).toBe('size')
    expect(checkImage({ type: 'image/png', size: 1024 }, MAX_IMAGES)).toBe('count')
    expect(checkImage({ type: 'image/png', size: 1024 }, MAX_IMAGES - 1)).toBeNull()
  })

  it('常见图片类型都放行', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp', 'image/gif']) {
      expect(checkImage({ type, size: 1024 }, 0)).toBeNull()
    }
  })
})

describe('imageIssueText', () => {
  it('四种原因都有可读文案', () => {
    expect(imageIssueText('type')).toContain('PNG')
    expect(imageIssueText('size')).toContain('10MB')
    expect(imageIssueText('count')).toContain(String(MAX_IMAGES))
    expect(imageIssueText('weird')).toBe('这张图加不进来')
  })
})

describe('buildContent', () => {
  it('没有图时 content 仍是字符串', () => {
    expect(buildContent('你好', {})).toBe('你好')
  })

  it('有图时图在前、文字在后', () => {
    expect(buildContent('这是什么', { a: 'data:image/jpeg;base64,AAA' })).toEqual([
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } },
      { type: 'text', text: '这是什么' },
    ])
  })

  it('纯图消息不带文字分片', () => {
    expect(buildContent('   ', { a: 'data:image/jpeg;base64,AAA' })).toEqual([
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } },
    ])
  })
})

describe('buildRequest 的图片', () => {
  it('没有字节的旧图按纯文字发', () => {
    const history = [{ role: 'user', content: '看图', images: [{ name: 'x.jpg', mime: 'image/jpeg' }] }]
    const req = buildRequest(history, { role: 'user', content: '继续' }, {})
    expect(req[1]).toEqual({ role: 'user', content: '看图' })
  })

  it('只带最近 3 条带图消息', () => {
    const img = (i: number) => ({
      role: 'user',
      content: `m${i}`,
      images: [{ name: `i${i}.jpg`, mime: 'image/jpeg' }],
    })
    const urls = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`i${i}.jpg`, 'data:x']))
    const history = [0, 1, 2, 3].map(img)
    const req = buildRequest(history, img(4), urls)
    const withImages = req.filter((m) => Array.isArray(m.content)).length
    expect(withImages).toBe(3)
  })

  it('一次最多 8 张图，最新的消息一定带图', () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ name: `g${i}.jpg`, mime: 'image/jpeg' }))
    const urls = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`g${i}.jpg`, 'data:x']))
    const history = [
      { role: 'user', content: 'a', images: many(4) },
      { role: 'user', content: 'b', images: many(4) },
    ]
    const req = buildRequest(history, { role: 'user', content: 'c', images: many(4) }, urls)
    const imageParts = req.flatMap((m) =>
      Array.isArray(m.content)
        ? m.content.filter((p: { type: string }) => p.type === 'image_url')
        : []
    )
    expect(imageParts).toHaveLength(8)
    expect(Array.isArray(req[req.length - 1].content)).toBe(true)
  })
})

describe('imagesOfConversation / countImages', () => {
  it('删会话时能列出所有图片名', () => {
    const messages = [
      { role: 'user', content: 'a', images: [{ name: 'p.jpg', mime: 'image/jpeg' }] },
      { role: 'assistant', content: 'b' },
      { role: 'user', content: 'c', images: [{ name: 'q.png', mime: 'image/png' }] },
    ]
    expect(imagesOfConversation(messages)).toEqual(['p.jpg', 'q.png'])
    expect(countImages(messages)).toBe(2)
  })

  it('没有图时返回空数组与 0', () => {
    expect(imagesOfConversation([msg('user', 'hi')])).toEqual([])
    expect(countImages([msg('user', 'hi')])).toBe(0)
  })
})

describe('canSend 的附件', () => {
  it('只有附件、没有文字时也能发', () => {
    expect(canSend('', false, 2)).toBe(true)
    expect(canSend('', false, 0)).toBe(false)
    expect(canSend('', true, 2)).toBe(false)
  })
})

describe('loadHistory 的图片字段', () => {
  it('保留合法的 images，丢掉坏字段但留文字', () => {
    const raw = [
      { role: 'user', content: '看图', images: [{ name: 'a.jpg', mime: 'image/jpeg' }] },
      { role: 'user', content: '坏的', images: [{ name: 42 }] },
      { role: 'user', content: '没有图' },
    ]
    const kept = loadHistory(raw)
    expect(kept[0].images).toEqual([{ name: 'a.jpg', mime: 'image/jpeg' }])
    expect(kept[1].images).toBeUndefined()
    expect(kept[1].content).toBe('坏的')
    expect(kept[2].images).toBeUndefined()
  })
})

describe('nextTitle', () => {
  it('首条带文字的消息成为标题', () => {
    expect(nextTitle('新对话', { role: 'user', content: '柴犬照片在哪' })).toBe('柴犬照片在哪')
  })

  it('纯图消息给「图片对话」', () => {
    expect(
      nextTitle('新对话', { role: 'user', content: '', images: [{ name: 'a.jpg', mime: 'image/jpeg' }] })
    ).toBe('图片对话')
  })

  it('已经有标题就不再改', () => {
    expect(nextTitle('柴犬照片', { role: 'user', content: '新的一句' })).toBeNull()
  })

  it('空白消息不改标题', () => {
    expect(nextTitle('新对话', { role: 'user', content: '   ' })).toBeNull()
  })
})

describe('会话的文件清单', () => {
  it('setConversationFiles 更新指定会话且不改入参', () => {
    const list = [newConversation('a', 1)] as Conversation[]
    const next = setConversationFiles(list, 'a', ['x.jpg']) as Conversation[]
    expect(next[0].files).toEqual(['x.jpg'])
    expect(list[0].files).toBeUndefined()
  })

  it('loadConversations 保留合法的 files，丢掉坏项', () => {
    const raw = [
      { id: 'a', title: '甲', createdAt: 1, updatedAt: 2, files: ['a.jpg', 'b.jpg'] },
      { id: 'b', title: '乙', createdAt: 1, updatedAt: 1, files: ['c.jpg', 42] },
    ]
    const list = loadConversations(raw) as Conversation[]
    expect(list[0].files).toEqual(['a.jpg', 'b.jpg'])
    expect(list[1].files).toEqual(['c.jpg'])
  })
})

describe('storageErrorText 的真实错误形状', () => {
  it('Tauri 拒绝时给的是字符串，也要认出来', () => {
    expect(storageErrorText('QUOTA_EXCEEDED: key conv:x 超过 1048576 字节')).toContain('存储空间满了')
  })

  it('单键超限说的是这个会话太长', () => {
    expect(storageErrorText(new Error('QUOTA_EXCEEDED: key conv:x 超过 262144 字节'))).toContain(
      '这个会话太长了'
    )
  })

  it('其余错误仍是保存失败', () => {
    expect(storageErrorText('IO: disk full')).toContain('保存失败')
    expect(storageErrorText(undefined)).toContain('保存失败')
  })
})

describe('纯图消息没有字节时的兜底', () => {
  it('用占位文字，避免发出空的 content', () => {
    const history = [{ role: 'user', content: '', images: [{ name: 'x.jpg', mime: 'image/jpeg' }] }]
    const req = buildRequest(history, { role: 'user', content: '继续' }, {})
    expect(req[1]).toEqual({ role: 'user', content: '[图片]' })
  })
})

type Assistant = { id: string; name: string; prompt: string; avatar?: string | null }
const asAssistants = (value: unknown) => value as Assistant[]
type Conv = Conversation & { assistantId: string }
const loadConv = loadConversations as unknown as (raw: unknown, assistantIds?: string[] | null) => Conv[]

describe('助理', () => {
  it('loadAssistants 归一化：非法项丢弃、avatar 仅字符串、重复 id 去重', () => {
    const raw = [
      { id: 'a', name: '写手', prompt: '你是写手', avatar: 'a.jpg' },
      { id: 'a', name: '重复', prompt: 'x' },
      { id: '', name: '无id', prompt: 'x' },
      { id: 'b', name: '坏头像', prompt: 'x', avatar: 42 },
      'oops',
    ]
    const list = asAssistants(loadAssistants(raw))
    expect(list[0].id).toBe('default')
    expect(list.map((a) => a.id)).toEqual(['default', 'a', 'b'])
    expect(list.find((a) => a.id === 'b')?.avatar).toBeUndefined()
  })

  it('loadAssistants：存储里的 default 条目以存储值为准，没有则补 DEFAULT_ASSISTANT', () => {
    const edited = asAssistants(loadAssistants([{ id: 'default', name: '小助手', prompt: '自定义' }]))
    expect(edited[0]).toEqual({ id: 'default', name: '小助手', prompt: '自定义', avatar: null })
    expect(loadAssistants(null)[0]).toEqual(DEFAULT_ASSISTANT)
  })

  it('loadAssistants：总数截到 ASSISTANT_LIMIT 且 default 必留', () => {
    const raw = Array.from({ length: ASSISTANT_LIMIT + 2 }, (_, i) => ({
      id: `a${i}`,
      name: `n${i}`,
      prompt: 'p',
    }))
    const list = asAssistants(loadAssistants(raw))
    expect(list).toHaveLength(ASSISTANT_LIMIT)
    expect(list[0].id).toBe('default')
    expect(list.some((a) => a.id === `a${ASSISTANT_LIMIT + 1}`)).toBe(false)
  })

  it('addAssistant 满返回 null，否则追加尾部', () => {
    const full = asAssistants(
      loadAssistants(
        Array.from({ length: ASSISTANT_LIMIT - 1 }, (_, i) => ({
          id: `a${i}`,
          name: `n${i}`,
          prompt: 'p',
        }))
      )
    )
    expect(addAssistant(full, { id: 'x', name: 'n', prompt: 'p' })).toBeNull()
    const next = asAssistants(addAssistant(asAssistants(loadAssistants([])), { id: 'x', name: 'n', prompt: 'p' }))
    expect(next[next.length - 1].id).toBe('x')
  })

  it('findAssistant 找得到与找不到', () => {
    const list = asAssistants(loadAssistants([{ id: 'a', name: 'n', prompt: 'p' }]))
    expect(findAssistant(list, 'a')?.name).toBe('n')
    expect(findAssistant(list, 'z')).toBeNull()
  })

  it('updateAssistant：空白不收、avatar 可设 null、id 忽略', () => {
    const list = asAssistants(loadAssistants([{ id: 'a', name: '旧名', prompt: '旧词', avatar: 'old.jpg' }]))
    const next = asAssistants(updateAssistant(list, 'a', { id: 'zzz', name: '  ', prompt: '新词', avatar: null }))
    expect(next.find((a) => a.id === 'a')).toEqual({ id: 'a', name: '旧名', prompt: '新词', avatar: null })
  })

  it('removeAssistant：default 不可删', () => {
    const list = asAssistants(loadAssistants([{ id: 'a', name: 'n', prompt: 'p' }]))
    expect(asAssistants(removeAssistant(list, 'default')).map((a) => a.id)).toEqual(['default', 'a'])
    expect(asAssistants(removeAssistant(list, 'a')).map((a) => a.id)).toEqual(['default'])
  })

  it('loadConversations：缺 assistantId 补 default；传列表时孤儿归 default', () => {
    const raw = [
      { id: 'c1', title: 't', createdAt: 1, updatedAt: 1 },
      { id: 'c2', title: 't', createdAt: 2, updatedAt: 2, assistantId: 'gone' },
    ]
    const convs = loadConv(raw, ['a1'])
    expect(convs.every((c) => c.assistantId === 'default')).toBe(true)
    expect(loadConv(raw, ['a1', 'gone']).find((c) => c.id === 'c2')?.assistantId).toBe('gone')
  })

  it('newConversation 带助理 id；buildRequest 用自定义提示词', () => {
    expect((newConversation('c', 1, 'a1') as Conv).assistantId).toBe('a1')
    const req = buildRequest([], msg('user', 'hi'), {}, '你是测试助理')
    expect(req[0]).toEqual({ role: 'system', content: '你是测试助理' })
  })
})
