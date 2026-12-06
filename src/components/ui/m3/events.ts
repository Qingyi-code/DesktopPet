/** MWC 的 change 事件只带 host 属性，读值统一走这三个函数，便于脱离 DOM 测试。 */
export function readBoolean(target: unknown, key: 'selected' | 'checked'): boolean {
  const value = (target as Record<string, unknown> | null)?.[key]
  return value === true
}

export function readStringValue(target: unknown): string {
  const value = (target as { value?: unknown } | null)?.value
  return typeof value === 'string' ? value : ''
}

export function readNumberValue(target: unknown): number {
  const value = (target as { value?: unknown } | null)?.value
  const next = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(next) ? next : 0
}
