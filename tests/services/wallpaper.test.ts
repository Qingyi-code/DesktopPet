import { describe, it, expect, vi } from 'vitest'
import { pickWallpaper, wallpaperBgValue } from '../../src/services/wallpaper'

describe('wallpaperBgValue', () => {
  it('只输出纯 url()，不含 background 简写专属语法（IACVT）', () => {
    const value = wallpaperBgValue('asset:///data/wallpaper/1.png')
    expect(value).toBe('url("asset:///data/wallpaper/1.png")')
    expect(value).not.toMatch(/cover|center|no-repeat/)
  })

  it('空 URL 返回 null', () => {
    expect(wallpaperBgValue('')).toBeNull()
  })
})

describe('pickWallpaper', () => {
  it('成功返回新文件名', async () => {
    const invoke = vi.fn().mockResolvedValue('1.png')
    await expect(pickWallpaper(null, invoke)).resolves.toBe('1.png')
    expect(invoke).toHaveBeenCalledWith('wallpaper_import', { oldName: null })
  })

  it('取消与形状不对都返回 null', async () => {
    await expect(pickWallpaper('a.png', async () => null)).resolves.toBeNull()
    await expect(pickWallpaper('a.png', async () => 42)).resolves.toBeNull()
    await expect(pickWallpaper('a.png', async () => ({ name: 1 }))).resolves.toBeNull()
  })

  it('命令失败抛出可读错误', async () => {
    const invoke = vi.fn().mockRejectedValue('too big')
    await expect(pickWallpaper(null, invoke)).rejects.toThrow('壁纸选取失败')
  })
})
