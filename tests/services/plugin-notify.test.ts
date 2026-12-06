import { describe, it, expect } from 'vitest'
import { createNotifier, NOTICE_EVENT } from '../../src/services/plugin-notify'

describe('createNotifier', () => {
  it('后端返回 false 时不抛错，交给调用方决定怎么提示', async () => {
    const notify = createNotifier(async () => false, async () => {})
    await expect(notify({ title: 't', body: 'b' })).resolves.toBe(false)
  })

  it('标题正文都空时直接返回 false，不打 IPC', async () => {
    let called = 0
    const notify = createNotifier(async () => {
      called += 1
      return true
    })
    await expect(notify({ title: '  ', body: '' })).resolves.toBe(false)
    expect(called).toBe(0)
  })

  it('失败时发面板内提示事件，带上标题', async () => {
    const events: Array<{ event: string; payload: unknown }> = []
    const notify = createNotifier(
      async () => false,
      async (event, payload) => {
        events.push({ event, payload })
      }
    )
    await notify({ title: '专注结束', body: '休息一下' })
    expect(events[0].event).toBe(NOTICE_EVENT)
    expect(events[0].payload).toEqual({ message: '通知未送达：专注结束' })
  })

  it('成功时不发降级提示', async () => {
    let emitted = 0
    const notify = createNotifier(
      async () => true,
      async () => {
        emitted += 1
      }
    )
    await expect(notify({ title: 't', body: 'b' })).resolves.toBe(true)
    expect(emitted).toBe(0)
  })
})
