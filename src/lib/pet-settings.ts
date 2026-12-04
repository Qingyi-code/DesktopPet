/** 设置项的输入边界：界面上滑出范围的值不能被原样写盘 */
export function clampIdleRange(range: [number, number]): [number, number] {
  const [a, b] = range
  const low = Math.min(a, b)
  const high = Math.max(a, b)
  const clamp = (value: number): number => Math.min(60000, Math.max(1000, Math.round(value)))
  return [clamp(low), clamp(high)]
}

export function clampScale(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(2, Math.max(0.5, value))
}

/** 规格 §8.2 的默认尺寸是 240×240；缩放只改窗口尺寸，不再叠一层 CSS transform */
const PET_BASE_SIZE = 240

export function petWindowSize(scale: number): number {
  return Math.round(PET_BASE_SIZE * clampScale(scale))
}
