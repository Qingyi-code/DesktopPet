export type Route = 'panel' | 'settings'

/**
 * 设置页住在面板窗口里（§8.6），靠 hash 切换视图。
 * 未知 hash 一律回面板：用户手改地址栏不该得到一块空白。
 */
export function parseRoute(hash: string): Route {
  const path = hash.startsWith('#/') ? hash.slice(2) : ''
  if (path === 'settings' || path.startsWith('settings/')) return 'settings'
  return 'panel'
}

export function toHash(route: Route): string {
  return route === 'settings' ? '#/settings' : '#/panel'
}
