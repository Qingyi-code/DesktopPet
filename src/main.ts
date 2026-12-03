import './styles/tokens.css'
import { createApp } from 'vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import PetWindow from './windows/PetWindow.vue'
import PanelWindow from './windows/PanelWindow.vue'

const isPetWindow = getCurrentWindow().label === 'pet'
createApp(isPetWindow ? PetWindow : PanelWindow).mount('#app')
