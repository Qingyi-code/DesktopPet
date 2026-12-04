// 随手记：一张卡就是一条便签。整块内容区就是一个 textarea，输入停一下就落盘，
// 不随档位换版式——大卡小卡只是能看到的行数不同。
// 宿主只读 main 这一个文件并用 blob import 加载，所以这里不 import 任何东西。

export const PLACEHOLDER = '写点什么'

/** 停止输入多久后落盘。太长会在切页面时丢字，太短会每敲一下就写一次 JSON */
export const DEBOUNCE_MS = 400

/** 读取是异步的：只有卡里还空着才回填，否则会顶掉用户刚打的字 */
export function shouldRestore(saved, current) {
  return typeof saved === 'string' && saved !== '' && current === ''
}

const STYLE = `
.note { display: flex; flex-direction: column; height: 100%; gap: 2px; }
.note-box {
  flex: 1; width: 100%; min-height: 0; resize: none; border: 0; outline: none;
  background: transparent; color: var(--dp-color-on-surface); font: inherit;
  padding: 4px; box-sizing: border-box; line-height: 1.5;
}
.note-box::placeholder { color: var(--dp-color-on-surface-variant); }
.note-status {
  margin: 0; min-height: 12px; font-size: 10px; text-align: right;
  color: var(--dp-color-error, #b3261e);
}
`

const noteCard = {
  mount(el, ctx) {
    const style = document.createElement('style')
    style.textContent = STYLE

    const wrap = document.createElement('div')
    wrap.className = 'note'

    const box = document.createElement('textarea')
    box.className = 'note-box'
    box.placeholder = PLACEHOLDER
    box.spellcheck = false

    const status = document.createElement('p')
    status.className = 'note-status'

    wrap.append(box, status)
    el.append(style, wrap)

    let pending = null
    // 旧文本还没读回来时不能落盘：flush 会拿空串把已保存的便签覆盖掉
    let loaded = false

    const save = (value) => {
      ctx.services.storage
        .set('text', value)
        .then(() => {
          status.textContent = ''
        })
        .catch((err) => {
          status.textContent = '未保存'
          ctx.log.warn('保存便签失败', err)
        })
    }

    // 空文本也要写：用户把字删光同样是内容变更
    const flush = () => {
      if (pending !== null) {
        window.clearTimeout(pending)
        pending = null
      }
      if (loaded) save(box.value)
    }

    const onInput = () => {
      if (pending !== null) window.clearTimeout(pending)
      pending = window.setTimeout(() => {
        pending = null
        save(box.value)
      }, DEBOUNCE_MS)
    }

    box.addEventListener('input', onInput)

    ctx.services.storage
      .get('text')
      .then((saved) => {
        loaded = true
        if (shouldRestore(saved, box.value)) box.value = saved
      })
      .catch((err) => {
        loaded = true
        ctx.log.warn('读取便签失败', err)
      })

    return () => {
      box.removeEventListener('input', onInput)
      // 切页面/关面板时把还没到点的输入立刻写掉，否则最后几下会丢
      flush()
    }
  },
}

export function activate(ctx) {
  ctx.registerCard('note', noteCard)
  ctx.log.info('随手记已激活')
}
