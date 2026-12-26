// Связь с сервером: вход, продление входа, обрыв связи.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createApi } from '../src/api.js'

function setup({ onRpc = () => [200, { ok: true }], onRefresh = () => [200, 'refreshed'] } = {}) {
  const log = []
  const store = new Map()
  let time = 1_000_000
  let n = 0
  const token = (id) => ({ access_token: `token-${++n}`, refresh_token: `refresh-${n}`, expires_in: 3600, user: { id } })
  const api = createApi({
    url: 'https://db.test/', key: 'sb_publishable_1',
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    now: () => time,
    fetchFn: async (url, init) => {
      const path = url.replace('https://db.test', '')
      log.push({ path, auth: init.headers.Authorization, apikey: init.headers.apikey, body: JSON.parse(init.body) })
      let status = 200
      let body
      if (path.startsWith('/auth/v1/signup')) body = token('user-1')
      else if (path.startsWith('/auth/v1/token')) { [status, body] = onRefresh(); if (body === 'refreshed') body = token('user-1') } else [status, body] = onRpc(log)
      return { ok: status < 400, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) }
    },
  })
  return { api, log, store, wait: (ms) => { time += ms } }
}
const paths = (log) => log.map((x) => x.path.replace('/rest/v1/rpc/', ''))

test('первый запрос сам входит анонимно, одновременные запросы входят один раз', async () => {
  const { api, log } = setup()
  await Promise.all([api.rpc('a'), api.rpc('b'), api.call('tutor', {})])
  assert.equal(paths(log).filter((p) => p === '/auth/v1/signup').length, 1)
  assert.ok(log.slice(1).every((x) => x.auth === 'Bearer token-1' && x.apikey === 'sb_publishable_1'))
  assert.equal(log[0].auth, undefined, 'публичный ключ не уходит как вход')
  assert.equal(api.userId(), 'user-1')
})
test('вход продлевается заранее', async () => {
  const { api, log, wait } = setup()
  await api.rpc('a')
  wait(3600_000 - 30_000)
  await api.rpc('b')
  assert.deepEqual(paths(log), ['/auth/v1/signup', 'a', '/auth/v1/token?grant_type=refresh_token', 'b'])
  assert.equal(log[2].body.refresh_token, 'refresh-1')
  assert.equal(log[3].auth, 'Bearer token-2')
})
test('ответ 401: один раз продлить вход и повторить', async () => {
  let n = 0
  const { api, log } = setup({ onRpc: () => (++n === 1 ? [401, { message: 'JWT expired' }] : [200, 5]) })
  assert.equal(await api.rpc('a'), 5)
  assert.deepEqual(paths(log), ['/auth/v1/signup', 'a', '/auth/v1/token?grant_type=refresh_token', 'a'])
})
test('старый вход умер: выдаём новый', async () => {
  const { api, log, wait } = setup({ onRefresh: () => [400, { error: 'invalid_grant' }] })
  await api.rpc('a')
  wait(7200_000)
  await api.rpc('b')
  assert.deepEqual(paths(log).slice(2), ['/auth/v1/token?grant_type=refresh_token', '/auth/v1/signup', 'b'])
})
test('сервер лежит при продлении: старый вход не теряется', async () => {
  const { api, store, wait } = setup({ onRefresh: () => [500, 'oops'] })
  await api.rpc('a')
  wait(7200_000)
  await assert.rejects(api.rpc('b'), (e) => e.status === 500)
  assert.match(store.get('akylflow.auth'), /refresh-1/)
})
test('сообщение базы доходит до экрана, обрыв связи понятен', async () => {
  const { api } = setup({ onRpc: () => [404, { code: 'PT404', message: 'Группа с таким кодом не найдена' }] })
  await assert.rejects(api.rpc('a'), (e) => e.message === 'Группа с таким кодом не найдена' && e.code === 'PT404')
  const dead = createApi({ url: 'https://x', key: 'k', storage: { getItem: () => null, setItem: () => { throw new Error('нет места') } }, fetchFn: async () => { throw new TypeError('Failed to fetch') } })
  await assert.rejects(dead.rpc('a'), (e) => e.code === 'offline' && e.status === 0)
})
