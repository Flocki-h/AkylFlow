// Состояние приложения: хранится на телефоне, при наличии сервера отправляется туда.
import config from '../config.js'
import { useEffect, useState } from '../vendor/preact-htm.js'
import { createApi } from './api.js'
import { addDays, dayKey, now, setShift } from './logic/days.js'
import { freshState } from './logic/progress.js'
import { settle } from './logic/streak.js'
import { demoPeople, demoReport, demoState } from './demo.js'

export const DEMO = new URLSearchParams(location.search).has('demo')
const KEY = DEMO ? 'akylflow.demo' : 'akylflow.state'
const PENDING = 'akylflow.pending'
export const HAS_SERVER = !DEMO && Boolean(config.SUPABASE_URL && config.SUPABASE_KEY) && !config.SUPABASE_KEY.startsWith('sb_secret_')
if (config.SUPABASE_KEY.startsWith('sb_secret_')) console.error('В config.js секретный ключ. Убери его и создай новый в Supabase: этот уже виден всем.')

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* приватный режим */ } }

let state
if (DEMO) {
  const saved = read(KEY)
  setShift(saved?.shift ?? 0)
  state = saved ?? demoState(dayKey())
} else state = { ...freshState(), ...(read(KEY) ?? {}) }

const listeners = new Set()
const tell = () => listeners.forEach((f) => f())
export const getState = () => state
export function update(fn) {
  const next = fn(state)
  if (next !== state) { state = next; write(KEY, state); tell() }
  return state
}
// Вторая вкладка с тем же приложением не должна затирать прогресс первой.
addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { state = JSON.parse(e.newValue); tell() } })

let social = DEMO ? demoPeople(dayKey()) : { status: HAS_SERVER ? 'loading' : 'off', people: read('akylflow.people') ?? [], owns: [], nudges: [] }
const setSocial = (next) => { social = { ...social, ...next }; tell() }

export function useStore() {
  const [, redraw] = useState(0)
  useEffect(() => {
    const f = () => redraw((n) => n + 1)
    listeners.add(f)
    return () => listeners.delete(f)
  }, [])
  return { state, social }
}

/** Сегодняшний день. Экран сам обновится в полночь и при возвращении в приложение. */
export function useToday() {
  const [day, setDay] = useState(dayKey())
  useEffect(() => {
    const check = () => { setDay(dayKey()); if (state.onboarded) update((s) => settle(s, dayKey())) }
    check()
    const t = setInterval(check, 20000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check) }
  }, [])
  return day
}
export function useNow(ms = 30000) {
  const [t, set] = useState(now())
  useEffect(() => { const i = setInterval(() => set(now()), ms); return () => clearInterval(i) }, [ms])
  return t
}

/* ---------- ссылки: #f=код друга, #g=код группы, #r=код переноса ---------- */
export const link = (kind, code) => `${location.origin}${location.pathname}#${kind}=${code}`
export function takeLink() {
  const m = location.hash.match(/^#([fgr])=([\w-]{4,40})$/)
  if (!m) return
  write(PENDING, { ...(read(PENDING) ?? {}), [m[1]]: m[2].toUpperCase() })
  history.replaceState(history.state, '', location.pathname + location.search)
  tell()
}
export const pending = () => read(PENDING) ?? {}
export const dropPending = (k) => { const p = pending(); delete p[k]; write(PENDING, p); tell() }

/* ---------- сервер ---------- */
const api = HAS_SERVER ? createApi({ url: config.SUPABASE_URL, key: config.SUPABASE_KEY, storage: localStorage }) : null
let running = null
let again = false

const payload = (s) => {
  const today = dayKey()
  const days = Object.fromEntries(Object.entries(s.xpByDay).filter(([d]) => d > addDays(today, -30)))
  const { outbox, invite, restore, group, session, ...rest } = s
  return {
    name: s.name, order: s.order, xp: s.xp, streak: s.streak, longest: s.longest, lessons: Object.keys(s.lessons).length,
    active_days: s.activeDays.slice(-90), xp_by_day: days, state: rest, events: s.outbox.slice(0, 200), restore: s.restore ?? '',
  }
}
function accept(res, sent = []) {
  const done = new Set(sent.map((e) => JSON.stringify(e)))
  const testStarted = Boolean(state.tests.before || state.tests.after)
  update((s) => ({
    ...s,
    outbox: s.outbox.filter((e) => !done.has(JSON.stringify(e))),
    invite: res.me.invite, restore: res.me.restore, group: res.group,
    order: testStarted ? s.order : res.me.order,
  }))
  write('akylflow.people', res.people)
  setSocial({ status: 'ok', people: res.people, owns: res.owns, nudges: res.nudges })
}
async function syncOnce() {
  const body = payload(state)
  let res = await api.rpc('akyl_sync', { p: body })
  if (res.moved) {
    // Сервер не узнал телефон. Либо истёк вход (тогда код переноса вернёт профиль), либо прогресс забрали на другой телефон.
    try {
      const back = await api.rpc('akyl_restore', { p_code: state.restore })
      update((s) => ({ ...s, restore: back.me.restore }))
      res = await api.rpc('akyl_sync', { p: { ...payload(state) } })
    } catch (e) {
      if (e.code !== 'PT404') throw e
      update((s) => ({ ...s, moved: true }))
      return setSocial({ status: 'moved' })
    }
  }
  accept(res, body.events)
}
/** Отправляет прогресс и забирает новости. Не бросает ошибок: без связи всё останется на телефоне. */
export async function sync() {
  if (!api || !state.onboarded || state.moved) return
  if (running) { again = true; return running }
  running = (async () => {
    try {
      do { again = false; await syncOnce() } while (again || state.outbox.length > 200)
    } catch (e) {
      console.warn('sync', e)
      setSocial({ status: 'offline' })
    } finally { running = null }
  })()
  return running
}
/** Приглашения из ссылок. Возвращает сообщения для экрана. */
export async function usePending() {
  const p = pending()
  const said = []
  const run = async (kind, fn, args, text) => {
    if (!p[kind]) return
    try {
      const r = await api.rpc(fn, args)
      dropPending(kind)
      said.push(text(r))
    } catch (e) {
      if (e.code?.startsWith?.('PT')) dropPending(kind) // отказ по существу: повторять бесполезно
      said.push(e.message)
    }
  }
  if (!api || !state.onboarded || state.moved) return said
  await sync()
  await run('g', 'akyl_join_group', { p_code: p.g }, (r) => { accept(r); return `Ты в группе «${r.group.title}»` })
  await run('f', 'akyl_add_friend', { p_code: p.f }, (r) => `Теперь у вас с ${r.name} общий огонёк`)
  if (said.length) await sync()
  return said
}
const doing = (fn, args) => async (...a) => { const r = await api.rpc(fn, args(...a)); await sync(); return r }
export const server = {
  joinGroup: doing('akyl_join_group', (code) => ({ p_code: code })),
  leaveGroup: doing('akyl_leave_group', () => ({})),
  createGroup: doing('akyl_create_group', (title) => ({ p_title: title })),
  deleteGroup: doing('akyl_delete_group', (code) => ({ p_code: code })),
  kick: doing('akyl_kick', (id) => ({ p_person: id })),
  nudge: doing('akyl_nudge', (id) => ({ p_to: id })),
  removeFriend: doing('akyl_remove_friend', (id) => ({ p_id: id })),
  report: async () => (DEMO ? demoReport(dayKey()) : api.rpc('akyl_report')),
  restore: async (code) => {
    const r = await api.rpc('akyl_restore', { p_code: code })
    if (!r.state) throw new Error('По этому коду нет сохранённого прогресса')
    update(() => ({ ...freshState(), ...r.state, onboarded: true, moved: false, outbox: [], session: null, invite: r.me.invite, restore: r.me.restore, group: r.group }))
    dropPending('r')
    await sync()
  },
}
export async function eraseAll() {
  if (api && !state.moved) await api.rpc('akyl_forget').catch((e) => { if (e.code === 'offline') throw e })
  api?.forget()
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('akylflow.') && k !== 'akylflow.demo') localStorage.removeItem(k) } catch { /* нет хранилища */ }
  state = freshState()
  setSocial({ people: [], owns: [], nudges: [], status: HAS_SERVER ? 'loading' : 'off' })
}

/* ---------- ИИ-тьютор ---------- */
let tutorKnown = null
export async function tutorReady() {
  if (!api) return false
  tutorKnown ??= api.call('tutor', { ping: true }).then((r) => Boolean(r?.ready), () => { tutorKnown = null; return false })
  return tutorKnown
}
export async function askTutor(body) {
  try {
    return await api.call('tutor', body)
  } catch (e) {
    if (e.status === 500) await sync() // профиля ещё нет на сервере
    const text = {
      limit: 'На сегодня вопросы к ИИ-тьютору закончились. Завтра будут новые, а разбор задачи всегда под рукой.',
      site_limit: 'ИИ-тьютор сегодня ответил на все вопросы, что мог. Загляни в разбор задачи.',
      offline: 'Нет связи. Проверь интернет и спроси ещё раз.',
    }[e.code] ?? 'ИИ-тьютор не ответил. Спроси ещё раз через минуту.'
    throw new Error(text)
  }
}

/* ---------- демо ---------- */
export const demo = {
  nextDay: () => {
    const shift = (state.shift ?? 0) + 1
    setShift(shift)
    social = demoPeople(dayKey())
    update((s) => ({ ...settle(s, dayKey()), shift }))
  },
  restart: () => { setShift(0); social = demoPeople(dayKey()); update(() => demoState(dayKey())) },
}
