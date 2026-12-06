import { describe, it, expect, vi } from 'vitest'
import { exportThemeFile, importThemeFile } from '../../src/services/theme-admin'

describe('theme-admin', () => {
  it('取消返回 null', async () => {
    const invokeFn = vi.fn().mockResolvedValue(null)
    await expect(importThemeFile(invokeFn)).resolves.toBeNull()
    await expect(exportThemeFile('a', '{}', invokeFn)).resolves.toBeNull()
  })

  it('调用失败转成中文错误', async () => {
    const invokeFn = vi.fn().mockRejectedValue(new Error('boom'))
    await expect(importThemeFile(invokeFn)).rejects.toThrow('主题文件读取失败')
    await expect(exportThemeFile('a', '{}', invokeFn)).rejects.toThrow('主题文件写入失败')
  })

  it('导出把名称与内容一起交给命令', async () => {
    const invokeFn = vi.fn().mockResolvedValue('/tmp/a.json')
    await expect(exportThemeFile('午夜', '{}', invokeFn)).resolves.toBe('/tmp/a.json')
    expect(invokeFn).toHaveBeenCalledWith('theme_export', { name: '午夜', contents: '{}' })
  })
})
