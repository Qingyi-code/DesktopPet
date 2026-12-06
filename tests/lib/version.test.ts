import { describe, it, expect } from 'vitest'
import pkg from '../../package.json'
import conf from '../../src-tauri/tauri.conf.json'
import cargo from '../../src-tauri/Cargo.toml?raw'

describe('app identity', () => {
  it('三处版本号一致', () => {
    const cargoVersion = /^version = "(.+)"$/m.exec(cargo)?.[1]
    expect(conf.version).toBe(pkg.version)
    expect(cargoVersion).toBe(pkg.version)
  })

  it('identifier 不再是 example', () => {
    expect(conf.identifier).toBe('com.qingyi.desktoppet')
    expect(conf.identifier.includes('example')).toBe(false)
  })

  it('bundle 元信息齐全', () => {
    expect(conf.bundle.shortDescription?.length).toBeGreaterThan(0)
    expect(conf.bundle.publisher?.length).toBeGreaterThan(0)
  })
})
