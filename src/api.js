// Связь с сервером Supabase без сторонних библиотек: анонимный вход, вызов функций базы и ИИ-тьютора.
// Таблицы закрыты полностью: браузер может только вызвать функции akyl_*, а они сами проверяют, кто спрашивает.

export class ApiError extends Error {
  constructor(status, message, code) { super(message || `HTTP ${status}`); this.status = status; this.code = code }
}

export function createApi({ url, key, storage, storageKey = 'akylflow.auth', fetchFn = (...a) => fetch(...a), now = () => Date.now() }) {
  let session = null
  try { session = JSON.parse(storage.getItem(storageKey)) } catch { /* первый вход */ }
  let joining = null

  const save = (s) => {
    session = { access: s.access_token, refresh: s.refresh_token, until: now() + (s.expires_in ?? 3600) * 1000, id: s.user?.id }
    try { storage.setItem(storageKey, JSON.stringify(session)) } catch { /* приватный режим */ }
    return session
  }
  async function post(path, body, token) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 30000)
    let res
    let text
    try {
      res = await fetchFn(url.replace(/\/+$/, '') + path, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      })
      text = await res.text()
    } catch (e) {
      throw new ApiError(0, 'Нет связи с сервером', 'offline')
    } finally { clearTimeout(timer) }
    let data = null
    try { data = text ? JSON.parse(text) : null } catch { /* не JSON */ }
    if (!res.ok) throw new ApiError(res.status, data?.message ?? data?.msg ?? data?.error ?? text.slice(0, 200), data?.code ?? data?.error)
    return data
  }
  const signUp = async () => save(await post('/auth/v1/signup', { data: {} }))
  async function refresh() {
    try {
      return save(await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh }))
    } catch (e) {
      if (![400, 401, 403].includes(e.status)) throw e // сеть или сервер: старый вход ещё может ожить
      return signUp() // сервер узнает ученика по коду переноса, см. store.js
    }
  }
  /** Один вход на все одновременные запросы. */
  function ensure(force = false) {
    if (!force && session && session.until - now() > 60000) return Promise.resolve(session)
    joining ??= (session?.refresh ? refresh() : signUp()).finally(() => { joining = null })
    return joining
  }
  async function authed(path, body) {
    const s = await ensure()
    try {
      return await post(path, body, s.access)
    } catch (e) {
      if (e.status !== 401) throw e
      return post(path, body, (await ensure(true)).access)
    }
  }
  return {
    rpc: (name, args = {}) => authed(`/rest/v1/rpc/${name}`, args),
    call: (fn, body) => authed(`/functions/v1/${fn}`, body),
    userId: () => session?.id ?? null,
    forget: () => { session = null; try { storage.removeItem(storageKey) } catch { /* нет хранилища */ } },
  }
}
