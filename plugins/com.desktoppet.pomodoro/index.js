// 番茄钟：一个插件一个组件类型，实例之间不共享任何状态。
// 宿主只读 main 指向的这一个文件并用 blob import 加载，所以这里不 import 任何东西，
// 也不依赖 Vue——全部用原生 DOM。

export const FOCUS_SECONDS = 25 * 60

const STYLE = `
.pomo {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 8px; height: 100%; box-sizing: border-box;
  color: var(--dp-color-on-surface); font-family: inherit;
}
.pomo-time {
  font-size: 28px; font-weight: 600; line-height: 1;
  font-variant-numeric: tabular-nums; letter-spacing: 0.5px;
}
.pomo.is-compact .pomo-time { font-size: 20px; }
.pomo-actions { display: flex; gap: 6px; }
.pomo-btn {
  border: 0; border-radius: 999px; padding: 4px 10px; font-size: 11px;
  cursor: pointer; background: var(--dp-color-surface-container-high);
  color: var(--dp-color-on-surface); font-family: inherit;
}
.pomo-btn.is-primary { background: var(--dp-color-primary); color: var(--dp-color-on-primary); }
.pomo-hint { margin: 0; font-size: 10px; color: var(--dp-color-on-surface-variant); }
.pomo.is-compact .pomo-hint { display: none; }
`

/** 秒数 → MM:SS。负数与小数一律按"已经结束"处理 */
export function formatRemaining(seconds) {
  const safe = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(safe / 60)
  const rest = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

const pomodoroCard = {
  mount(el, ctx) {
    const style = document.createElement('style')
    style.textContent = STYLE

    const wrap = document.createElement('div')
    wrap.className = 'pomo'

    const timeEl = document.createElement('div')
    timeEl.className = 'pomo-time'

    const actions = document.createElement('div')
    actions.className = 'pomo-actions'

    const toggleBtn = document.createElement('button')
    toggleBtn.type = 'button'
    toggleBtn.className = 'pomo-btn is-primary'

    const resetBtn = document.createElement('button')
    resetBtn.type = 'button'
    resetBtn.className = 'pomo-btn'
    resetBtn.textContent = '重置'

    const hint = document.createElement('p')
    hint.className = 'pomo-hint'

    actions.append(toggleBtn, resetBtn)
    wrap.append(timeEl, actions, hint)
    el.append(style, wrap)

    // 计时状态全关在 mount 闭包里：两个番茄钟各自计时，不共享 interval
    let remaining = FOCUS_SECONDS
    let timer = null
    let running = false
    let completed = 0

    const render = () => {
      timeEl.textContent = formatRemaining(remaining)
      toggleBtn.textContent = running
        ? '暂停'
        : remaining === FOCUS_SECONDS
          ? '开始'
          : '继续'
      hint.textContent = completed > 0 ? `已完成 ${completed} 次` : '25 分钟专注'
    }

    const stopTimer = () => {
      running = false
      if (timer !== null) {
        window.clearInterval(timer)
        timer = null
      }
    }

    const finish = () => {
      stopTimer()
      completed += 1
      render()
      ctx.services.notify({ title: '专注结束', body: '25 分钟专注完成，休息一下' })
        .catch(() => undefined)
      ctx.services.pet.say('专注结束，休息一下').catch(() => undefined)
      ctx.services.storage
        .set('completed', completed)
        .catch((err) => ctx.log.warn('保存完成次数失败', err))
    }

    const tick = () => {
      remaining = Math.max(0, remaining - 1)
      if (remaining === 0) finish()
      else render()
    }

    const onToggle = () => {
      if (running) {
        stopTimer()
        render()
        return
      }
      if (remaining === 0) remaining = FOCUS_SECONDS
      running = true
      timer = window.setInterval(tick, 1000)
      render()
    }

    const onReset = () => {
      stopTimer()
      remaining = FOCUS_SECONDS
      render()
    }

    toggleBtn.addEventListener('click', onToggle)
    resetBtn.addEventListener('click', onReset)

    // 小档只留数字和主按钮，靠 cols 判断而不是量像素：档位是设计好的，像素是结果
    const syncLayout = () => {
      const compact = ctx.size.cols <= 2
      wrap.classList.toggle('is-compact', compact)
      resetBtn.style.display = compact ? 'none' : ''
    }
    syncLayout()
    render()
    const offResize = ctx.onResize(syncLayout)

    ctx.services.storage
      .get('completed')
      .then((saved) => {
        if (typeof saved !== 'number') return
        completed = saved
        render()
      })
      .catch((err) => ctx.log.warn('读取完成次数失败', err))

    return () => {
      stopTimer()
      offResize()
      toggleBtn.removeEventListener('click', onToggle)
      resetBtn.removeEventListener('click', onReset)
    }
  },
}

export function activate(ctx) {
  ctx.registerCard('pomodoro', pomodoroCard)
  ctx.log.info('番茄钟已激活')
}
