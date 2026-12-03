// 最小插件示例：验证「磁盘扫描 → blob 加载 → activate → mount」整条链路。
// 只有 ESM 导出 activate 这一个要求，不依赖 Vue 或任何宿主模块。

export function activate(ctx) {
  ctx.log.info('hello 插件已激活')

  ctx.registerCard('hello', {
    mount(el, card) {
      const wrap = document.createElement('div')
      wrap.style.cssText =
        'display:flex;align-items:center;gap:8px;height:100%;color:var(--dp-color-on-surface);font-size:12px'

      const label = document.createElement('span')
      label.textContent = '来自插件的问候'

      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = '点我'
      button.style.cssText =
        'border:0;border-radius:999px;padding:3px 10px;font-size:11px;cursor:pointer;' +
        'background:var(--dp-color-primary);color:var(--dp-color-on-primary)'

      let count = 0
      const onClick = () => {
        count += 1
        button.textContent = `点了 ${count} 次`
      }
      button.addEventListener('click', onClick)

      wrap.append(label, button)
      el.append(wrap)

      // 尺寸变化由宿主推过来，插件自己不用 addEventListener('resize')
      card.onResize((size) => {
        label.textContent = `来自插件的问候（${size.cols}×${size.rows}）`
      })

      return () => {
        button.removeEventListener('click', onClick)
      }
    },
  })
}
