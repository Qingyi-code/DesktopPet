import { invoke } from '@tauri-apps/api/core'
import type { Storage } from '../lib/plugin-api'

type Invoker = (command: string, args?: Record<string, unknown>) => Promise<unknown>

/**
 * 存储的唯一写者是 Rust（§8.5.2）：前端只是 RPC，不持文件、不做防抖。
 * 组件窗口和面板可能同时写同一个插件，各持一份内存副本一定会互相覆盖。
 */
function createStorage(pluginId: string, instanceId: string | undefined, invokeFn: Invoker): Storage {
  const scope = instanceId === undefined ? {} : { instanceId }

  return {
    async get<T = unknown>(key: string): Promise<T | undefined> {
      // Rust 的 `Option<Value>` 把"没有这个 key"发成 null，所以 null 一律当缺失：
      // 存过的 null 读回来也是 undefined，别拿 null 当哨兵值用
      const value = await invokeFn('plugin_storage_get', { pluginId, ...scope, key })
      return value === null || value === undefined ? undefined : (value as T)
    },

    async set(key: string, value: unknown): Promise<void> {
      if (value === undefined) {
        // undefined 等价于删除，不要写成 null——null 是一个合法值
        await invokeFn('plugin_storage_set', { pluginId, ...scope, key, value: null })
        return
      }
      try {
        // 先自己过一遍序列化：循环引用交给 Rust 报错的话，错误信息里没有 key
        JSON.stringify(value)
      } catch (err) {
        throw new Error(`插件存储无法序列化 key「${key}」：${String(err)}`)
      }
      await invokeFn('plugin_storage_set', { pluginId, ...scope, key, value })
    },

    async remove(key: string): Promise<void> {
      await invokeFn('plugin_storage_set', { pluginId, ...scope, key, value: null })
    },

    async keys(): Promise<string[]> {
      const value = await invokeFn('plugin_storage_keys', { pluginId, ...scope })
      return Array.isArray(value) ? (value as string[]) : []
    },

    async clear(): Promise<void> {
      await invokeFn('plugin_storage_clear', { pluginId, ...scope })
    },
  }
}

/** 实例级：同一个 key 在不同实例里指向不同位置 */
export function createInstanceStorage(
  pluginId: string,
  instanceId: string,
  invokeFn: Invoker = invoke
): Storage {
  return createStorage(pluginId, instanceId, invokeFn)
}

/** 插件级：所有实例所有组件共用一份，会串——插件自己加 key 前缀约定 */
export function createSharedStorage(pluginId: string, invokeFn: Invoker = invoke): Storage {
  return createStorage(pluginId, undefined, invokeFn)
}
