/**
 * Host UI Kit v1：插件可以直接写这些标签，由宿主在 main.ts 里统一注册。
 * 增删标签等于改插件 API，删除或重命名按破坏性变更处理。
 */
export const M3_UI_TAGS = [
  'md-checkbox',
  'md-divider',
  'md-filled-button',
  'md-filter-chip',
  'md-icon-button',
  'md-list',
  'md-list-item',
  'md-outlined-button',
  'md-outlined-select',
  'md-outlined-text-field',
  'md-radio',
  'md-select-option',
  'md-slider',
  'md-switch',
  'md-text-button',
] as const

/** 只给宿主内部用，不写进插件契约。 */
export const M3_HOST_ONLY_TAGS = ['md-dialog'] as const
