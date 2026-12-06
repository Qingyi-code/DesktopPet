import { describe, it, expect } from 'vitest'
import { createFileService, extFromMime } from '../../src/services/plugin-files'

describe('createFileService', () => {
  it('save 用原始字节发 IPC，带插件与实例头', async () => {
    const calls: Array<{ cmd: string; args: unknown; opts?: unknown }> = []
    const invokeFn = async (cmd: string, args?: unknown, opts?: unknown) => {
      calls.push({ cmd, args, opts })
      return { name: 'inst_A-1-0a0a.png', size: 3, mime: 'image/png' }
    }
    const files = createFileService('p', 'inst_A', invokeFn)
    const saved = await files.save(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }))
    expect(saved.name).toBe('inst_A-1-0a0a.png')
    expect(calls[0].cmd).toBe('plugin_files_save')
    expect(calls[0].opts).toMatchObject({
      headers: { 'x-plugin-id': 'p', 'x-instance-id': 'inst_A' },
    })
  })

  it('remove 把 name 透传，不自己拼路径', async () => {
    const calls: string[] = []
    const files = createFileService('p', 'i', async (cmd, args) => {
      calls.push(`${cmd}:${(args as { name: string }).name}`)
      return null
    })
    await files.remove('a.png')
    expect(calls[0]).toBe('plugin_files_remove:a.png')
  })

  it('pick 把 accept 原样交给后端，返回值直接透传', async () => {
    const files = createFileService('p', 'i', async (cmd, args) => {
      expect(cmd).toBe('plugin_files_pick')
      expect(args).toMatchObject({
        pluginId: 'p',
        instanceId: 'i',
        accept: ['image/*'],
        multiple: true,
      })
      return [{ name: 'a.png', size: 1, mime: 'image/png', url: 'asset://a' }]
    })
    const picked = await files.pick({ accept: ['image/*'], multiple: true })
    expect(picked[0].name).toBe('a.png')
  })

  it('url 未初始化时是空串，越界名字也是空串', () => {
    const files = createFileService('p', 'i', async () => null)
    expect(files.url('a.png')).toBe('')
    expect(files.url('../data.json')).toBe('')
  })
})

describe('extFromMime', () => {
  it('已知类型取出扩展名', () => {
    expect(extFromMime('image/png')).toBe('png')
    expect(extFromMime('video/mp4')).toBe('mp4')
  })

  it('未知类型回落 bin', () => {
    expect(extFromMime('application/vnd.x')).toBe('bin')
    expect(extFromMime('')).toBe('bin')
  })
})
