/**
 * The app is served from /platform-v2/ and routes live after the hash:
 * /platform-v2/#/growth
 * A real path such as /growth 404s on reload because the host has no such file.
 */

/** Các trang quản trị nền tảng (agent, chi nhánh, hệ thống, nhật ký) nằm trong nút Cài đặt. */
export function isSettingsPath(path: string) {
  return ['/settings', '/agents', '/branches', '/system', '/audit'].some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  )
}

function basePath() {
  const base = import.meta.env.BASE_URL || '/'
  return base.endsWith('/') ? base : `${base}/`
}

/** Route path inside the hash. Falls back to the pathname when there is no hash. */
export function appPathname() {
  const raw = window.location.hash.replace(/^#/, '')
  if (raw) {
    const path = (raw.split('?')[0] || '/').trim()
    if (!path || path === '/') return '/'
    return path.startsWith('/') ? path : `/${path}`
  }
  let path = window.location.pathname.replace(/\/index\.html$/, '/')
  const base = basePath()
  if (base !== '/' && path.startsWith(base)) path = path.slice(base.length - 1)
  else if (base !== '/' && path === base.replace(/\/$/, '')) path = '/'
  if (!path || path === '/') return '/'
  return path.startsWith('/') ? path : `/${path}`
}

/** Query string carried inside the hash (`#/history?category=…`). */
export function appSearchParams() {
  const raw = window.location.hash.replace(/^#/, '')
  const queryIndex = raw.indexOf('?')
  if (queryIndex !== -1) return new URLSearchParams(raw.slice(queryIndex + 1))
  return new URLSearchParams(window.location.search)
}

/** Absolute path + hash, safe to pass to history.pushState. */
export function appHref(route: string) {
  if (!route || route === '/') return basePath()
  const hash = route.startsWith('/') ? route : `/${route}`
  return `${basePath()}#${hash}`
}

function canonical(url: string) {
  const [before, hash = ''] = url.split('#')
  const path = before.replace(/\/index\.html$/, '').replace(/\/+$/, '') || ''
  return hash ? `${path}/#${hash}` : `${path}/`
}

export function pushAppRoute(route: string, replace = false) {
  const next = appHref(route)
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (canonical(current) === canonical(next)) return
  const update = replace ? window.history.replaceState : window.history.pushState
  update.call(window.history, {}, '', next)
  // HashRouter (react-router) chỉ nghe popstate: báo cho nó biết đường dẫn đã đổi.
  window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
}
