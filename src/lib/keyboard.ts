export interface KeyTargetLike {
  tagName?: string
  isContentEditable?: boolean
}

/**
 * 全局快捷键必须先问一句"焦点在输入框里吗"。
 * 否则编辑态下在抽屉搜索框里按退格，会删掉选中的卡片。
 */
export function shouldIgnoreKeyTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false
  const { tagName, isContentEditable } = target as KeyTargetLike
  if (isContentEditable) return true
  if (!tagName) return false
  const tag = tagName.toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}
