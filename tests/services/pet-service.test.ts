import { describe, it, expect } from 'vitest'
import { createPetService } from '../../src/services/pet-service'

describe('createPetService', () => {
  it('say 默认 4000ms，发到 pet 窗口', async () => {
    const sent: Array<{ target: string; event: string; payload: unknown }> = []
    const pet = createPetService(async (target, event, payload) => {
      sent.push({ target, event, payload })
    })
    await pet.say('专注中')
    expect(sent[0]).toEqual({
      target: 'pet',
      event: 'dp://pet-say',
      payload: { text: '专注中', ms: 4000 },
    })
  })

  it('say 的自定义时长原样传给宠物窗口', async () => {
    const sent: Array<unknown> = []
    const pet = createPetService(async (_target, _event, payload) => {
      sent.push(payload)
    })
    await pet.say('休息', 1500)
    expect(sent[0]).toEqual({ text: '休息', ms: 1500 })
  })

  it('play 发状态名，不校验合法性（校验在宠物窗口）', async () => {
    const sent: string[] = []
    const pet = createPetService(async (_target, event, payload) => {
      sent.push(`${event}:${(payload as { state: string }).state}`)
    })
    await pet.play('happy')
    expect(sent[0]).toBe('dp://pet-play:happy')
  })
})
