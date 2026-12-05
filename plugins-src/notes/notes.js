// 随手记（Vue 版）的纯逻辑：从 plugins/com.desktoppet.notes 移植，行为逐行对齐。
// 宿主只读 main 这一个文件并用 blob import 加载，逻辑与 UI 分开只为能跑单测。

/** 输入框占位文案，与原生版一致 */
export const PLACEHOLDER = '写点什么'

/** 停止输入多久后落盘。太长会在切页面时丢字，太短会每敲一下就写一次 JSON */
export const DEBOUNCE_MS = 400

/** 卡片标题，宿主 token 字号渲染在顶部 */
export const TITLE = '随手记'

/** 读取是异步的：只有卡里还空着才回填，否则会顶掉用户刚打的字 */
export function shouldRestore(saved, current) {
  return typeof saved === 'string' && saved !== '' && current === ''
}

/** 标题归一化：空白一律回落到默认标题，其余去首尾空白 */
export function titleOrDefault(value) {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  return trimmed === '' ? TITLE : trimmed
}
