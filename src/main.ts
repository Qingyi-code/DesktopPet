import './styles/tokens.css'
import { createApp } from 'vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { instanceIdFromLabel } from './lib/card-window'
import PetWindow from './windows/PetWindow.vue'
import CardWindow from './windows/CardWindow.vue'
import PanelWindow from './windows/PanelWindow.vue'

const label = getCurrentWindow().label
const cardInstanceId = instanceIdFromLabel(label)

if (label === 'pet') {
  createApp(PetWindow).mount('#app')
} else if (cardInstanceId) {
  // 组件窗口：label 就是身份，不用 hash 路由传参
  createApp(CardWindow, { instanceId: cardInstanceId }).mount('#app')
} else {
  createApp(PanelWindow).mount('#app')
}
