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
} from '../../plugins/com.desktoppet.chat/index.js'

const msg = (role: string, content: string) => ({ role, content })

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
    const messages = buildRequest(history, '在吗')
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
    expect(next.map((c) => c.id)).toEqual(['b', 'a'])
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
    expect(loadConversations(raw).map((c) => c.id)).toEqual(['c', 'a'])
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
    expect(removeConversation(list, 'a').map((c) => c.id)).toEqual(['b'])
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
    expect(out.conversation.title).toBe('以前的对话')
    expect(out.conversation.id).toBe('b')
    expect(out.messages).toHaveLength(1)
  })
})

describe('storageErrorText', () => {
  it('QUOTA_EXCEEDED 说的是存储满了', () => {
    expect(storageErrorText(new Error('QUOTA_EXCEEDED: key conv:x 超过 262144 字节'))).toContain(
      '存储空间满了'
    )
    expect(storageErrorText(new Error('别的错'))).toContain('保存失败')
  })
})
