import './styles/tokens.css'
import './styles/controls.css'
import 'material-symbols/rounded.css'
import './components/ui/m3/register'
import { createApp } from 'vue'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { instanceIdFromLabel } from './lib/card-window'
import { initAppPaths } from './services/app-paths'
import { loadSettings } from './services/settings'
import { initThemeBridge } from './theme/runtime'
import PetWindow from './windows/pet/PetWindow.vue'
import CardWindow from './windows/card/CardWindow.vue'
import PanelWindow from './windows/panel/PanelWindow.vue'
import SettingsWindow from './windows/settings/SettingsWindow.vue'

const label = getCurrentWindow().label
const cardInstanceId = instanceIdFromLabel(label)

// ctx.asset() 是同步签名，根目录必须在这之前缓存好
await initAppPaths()

// 主题先落地再挂载：否则会先闪一帧默认配色
await initThemeBridge({
  load: loadSettings,
  listen: (cb) => listen('dp://settings-changed', () => cb()).then((off) => off),
  systemDark: () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  watchSystem: (cb) => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    query.addEventListener('change', cb)
    return () => query.removeEventListener('change', cb)
  },
}).catch((err) => {
  console.warn('[theme] 初始化失败，沿用 CSS 里的默认配色', err)
})

if (label === 'pet') {
  createApp(PetWindow).mount('#app')
} else if (label === 'settings') {
  createApp(SettingsWindow).mount('#app')
} else if (cardInstanceId) {
  // 组件窗口：label 就是身份，不用 hash 路由传参
  createApp(CardWindow, { instanceId: cardInstanceId }).mount('#app')
} else {
  createApp(PanelWindow).mount('#app')
}
