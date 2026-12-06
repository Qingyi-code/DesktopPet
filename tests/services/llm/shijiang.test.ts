import { expect, it } from 'vitest'
import { readShijiangReply, toShijiangCall } from '../../../src/services/llm/shijiang'

it('只取最后一条 user，丢弃 system 与历史', () => {
  expect(
    toShijiangCall({
      messages: [
        { role: 'system', content: '人设' },
        { role: 'user', content: '旧问题' },
        { role: 'assistant', content: '旧回答' },
        { role: 'user', content: '新问题' },
      ],
    })
  ).toEqual({ endpoint: 'chat', body: { message: '新问题' } })
})

it('分片数组拼文字，只取第一张 data URL 图片', () => {
  expect(
    toShijiangCall({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '看这个' },
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AA' } },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,BB' } },
          ],
        },
      ],
    })
  ).toEqual({
    endpoint: 'chat_image',
    body: { message: '看这个', image: 'data:image/jpeg;base64,AA' },
  })
})

it('没有用户消息或内容为空抛 config', () => {
  expect(() => toShijiangCall({ messages: [{ role: 'assistant', content: 'x' }] })).toThrowError(
    /用户消息/
  )
  expect(() => toShijiangCall({ messages: [{ role: 'user', content: '   ' }] })).toThrowError(
    /用户消息/
  )
})

it('解析 reply，media 丢弃，坏 JSON 抛 server', () => {
  expect(readShijiangReply('{"reply":"你好","media":[{"url":"/x.png"}]}')).toBe('你好')
  expect(readShijiangReply('{"reply":""}')).toBeNull()
  expect(readShijiangReply('{"media":[]}')).toBeNull()
  expect(() => readShijiangReply('<html>')).toThrowError(/JSON/)
  expect(() => readShijiangReply('{"reply":42}')).toThrowError(/reply/)
})
