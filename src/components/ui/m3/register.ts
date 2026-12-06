/**
 * 宿主 UI Kit 注册入口：必须在任何窗口 createApp 之前 import，
 * 这样设置页、面板、独立卡片窗口与插件 Shadow DOM 共用同一份 customElements。
 */
import '@material/web/button/filled-button.js'
import '@material/web/button/outlined-button.js'
import '@material/web/button/text-button.js'
import '@material/web/icon/icon.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/checkbox/checkbox.js'
import '@material/web/switch/switch.js'
import '@material/web/radio/radio.js'
import '@material/web/slider/slider.js'
import '@material/web/textfield/outlined-text-field.js'
import '@material/web/select/outlined-select.js'
import '@material/web/select/select-option.js'
import '@material/web/list/list.js'
import '@material/web/list/list-item.js'
import '@material/web/divider/divider.js'
import '@material/web/chips/filter-chip.js'
import '@material/web/dialog/dialog.js'

export { M3_HOST_ONLY_TAGS, M3_UI_TAGS } from './tags'
