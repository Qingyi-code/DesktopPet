// 最小插件示例：验证「磁盘扫描 → blob 加载 → activate → mount」整条链路。
// 只有 ESM 导出 activate 这一个要求，不依赖 Vue 或任何宿主模块。

export function activate(ctx) {
  ctx.log.info('hello 插件已激活')

  // 命令：清单里声明过 contributes.commands[].id，这里才是真能跑的实现
  ctx.registerCommand('hello', () => ctx.services.pet.say('你好呀'))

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
      // 实例级存储：重开应用数字还在，两个实例各算各的
      card.services.storage
        .get('count')
        .then((saved) => {
          if (typeof saved !== 'number') return
          count = saved
          button.textContent = `点了 ${count} 次`
        })
        .catch((err) => card.log.warn('读取计数失败', err))

      const onClick = () => {
        count += 1
        button.textContent = `点了 ${count} 次`
        card.services.storage.set('count', count).catch((err) => card.log.warn('保存计数失败', err))
      }
      button.addEventListener('click', onClick)

      const expand = document.createElement('button')
      expand.type = 'button'
      expand.textContent = '在窗口中打开'
      expand.style.cssText =
        'border:0;border-radius:999px;padding:3px 10px;font-size:11px;cursor:pointer;' +
        'background:var(--dp-color-surface-container-high);color:var(--dp-color-on-surface)'
      const onExpand = async () => {
        const result = await card.requestExpand()
        card.log.info('requestExpand 返回', result)
        if (!result.ok) expand.textContent = `打不开：${result.reason}`
      }
      expand.addEventListener('click', onExpand)

      wrap.append(label, button, expand)
      el.append(wrap)

      // 尺寸变化由宿主推过来，插件自己不用 addEventListener('resize')
      card.onResize((size) => {
        label.textContent = `来自插件的问候（${size.cols}×${size.rows}）`
      })

      return () => {
        button.removeEventListener('click', onClick)
        expand.removeEventListener('click', onExpand)
      }
    },
  })
}
