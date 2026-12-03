import type { CardModule, PluginModule } from '../lib/plugin-api'
import type { CardSpec } from '../lib/grid'

/** 内置样例插件：不依赖 Vue，只用 DOM——顺便证明插件不需要宿主框架 */
export const POMODORO_CARD: CardSpec = {
  key: 'builtin.focus:pomodoro',
  cardId: 'pomodoro',
  title: '番茄钟',
  pluginId: 'builtin.focus',
  pluginName: '专注',
  defaultSizeId: 'small',
  sizes: [
    { id: 'small', w: 2, h: 2, label: '小' },
    { id: 'medium', w: 3, h: 3, label: '中' },
  ],
}

const FOCUS_SECONDS = 25 * 60

const STYLE = `
:host { display: block; height: 100%; }
.pomo {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 8px; height: 100%; color: var(--dp-color-on-surface);
  font-family: inherit; box-sizing: border-box;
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
.pomo.is-compact .pomo-actions { gap: 4px; }
`

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

const pomodoroCard: CardModule = {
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

    // 实例状态全部关在 mount 闭包里：两个番茄钟各自计时，不会共享一个 interval
    let remaining = FOCUS_SECONDS
    let timer: number | null = null
    let running = false

    const render = (): void => {
      timeEl.textContent = formatTime(remaining)
      toggleBtn.textContent = running ? '暂停' : remaining === FOCUS_SECONDS ? '开始' : '继续'
      hint.textContent = remaining === 0 ? '完成一段专注' : running ? '专注中…' : '25 分钟专注'
    }

    const stopTimer = (): void => {
      running = false
      if (timer !== null) {
        window.clearInterval(timer)
        timer = null
      }
    }

    const tick = (): void => {
      remaining = Math.max(0, remaining - 1)
      if (remaining === 0) stopTimer()
      render()
    }

    const onToggle = (): void => {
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

    const onReset = (): void => {
      stopTimer()
      remaining = FOCUS_SECONDS
      render()
    }

    toggleBtn.addEventListener('click', onToggle)
    resetBtn.addEventListener('click', onReset)

    // 小档只留数字和主按钮，靠 cols 判断而不是量像素：档位是设计好的，像素是结果
    const syncLayout = (): void => {
      wrap.classList.toggle('is-compact', ctx.size.cols <= 2)
      resetBtn.style.display = ctx.size.cols <= 2 ? 'none' : ''
    }
    syncLayout()
    render()
    ctx.onResize(syncLayout)

    return () => {
      stopTimer()
      toggleBtn.removeEventListener('click', onToggle)
      resetBtn.removeEventListener('click', onReset)
    }
  },
}

export const pomodoroPlugin: PluginModule = {
  activate(ctx) {
    ctx.registerCard('pomodoro', pomodoroCard)
    ctx.log.info('样例插件已激活')
  },
}
