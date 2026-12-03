import type { Logger } from './plugin-api'

/**
 * 插件日志统一带作用域前缀：插件作者 console 一把梭时，宿主能分清是谁在刷屏。
 * 走 console 而不是写文件——日志落盘属于 M5 的日志服务。
 */
export function createLogger(scope: string): Logger {
  const prefix = `[${scope}]`
  return {
    debug: (message, ...rest) => console.debug(prefix, message, ...rest),
    info: (message, ...rest) => console.info(prefix, message, ...rest),
    warn: (message, ...rest) => console.warn(prefix, message, ...rest),
    error: (message, ...rest) => console.error(prefix, message, ...rest),
  }
}
