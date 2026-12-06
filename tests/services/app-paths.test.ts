import { describe, it, expect } from 'vitest'
import { normalizeRelPath, createPathResolver } from '../../src/services/app-paths'

describe('normalizeRelPath', () => {
  it('普通相对路径原样返回', () => {
    expect(normalizeRelPath('img/bg.png')).toBe('img/bg.png')
  })
  it('绝对路径与上跳一律拒绝', () => {
    expect(normalizeRelPath('/etc/passwd')).toBeNull()
    expect(normalizeRelPath('../../settings.json')).toBeNull()
    expect(normalizeRelPath('img/../../x.png')).toBeNull()
  })
  it('空串与反斜杠拒绝', () => {
    expect(normalizeRelPath('')).toBeNull()
    expect(normalizeRelPath('img\\bg.png')).toBeNull()
  })
})

describe('createPathResolver', () => {
  const r = createPathResolver({ appData: '/data/app', convert: (p) => p })

  it('asset 指向 plugins/<pluginId> 下', () => {
    expect(r.assetUrl('com.a.p', 'img/bg.png')).toBe('/data/app/plugins/com.a.p/img/bg.png')
  })
  it('越界返回空串而不是宿主路径', () => {
    expect(r.assetUrl('com.a.p', '../settings.json')).toBe('')
  })
  it('fileUrl 指向 plugin-data/<pluginId>/files/<instanceId>', () => {
    expect(r.fileUrl('p', 'inst_A', 'a.png')).toBe('/data/app/plugin-data/p/files/inst_A/a.png')
  })
  it('fileUrl 的 name 含分隔符时返回空串', () => {
    expect(r.fileUrl('p', 'inst_A', '../data.json')).toBe('')
  })
  it('wallpaperUrl 拼接 wallpaper 目录并校验路径', () => {
    expect(r.wallpaperUrl('123.png')).toBe('/data/app/wallpaper/123.png')
    expect(r.wallpaperUrl('../etc/passwd')).toBe('')
    expect(r.wallpaperUrl('/abs.png')).toBe('')
    expect(r.wallpaperUrl('')).toBe('')
  })
})
