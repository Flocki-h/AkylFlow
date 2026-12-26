// Сайт и его сервер на одном адресе, без интернета: настоящая база (PGlite), настоящая функция тьютора, вместо ИИ заглушка.
// Запуск: node tests/e2e/server.mjs 8124
import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const port = Number(process.argv[2] ?? 8124)
const root = fileURLToPath(new URL('../../', import.meta.url))
const home = `http://127.0.0.1:${port}`
const db = new PGlite()
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create table auth.users (id uuid primary key default gen_random_uuid());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`)
await db.exec(await readFile(join(root, 'supabase/schema.sql'), 'utf8'))

let queue = Promise.resolve()
const alone = (job) => { const r = queue.then(job); queue = r.catch(() => {}); return r } // одно соединение: запросы по очереди
const rpc = (role, uid, fn, args) => alone(async () => {
  await db.exec(`set role ${role}; set request.jwt.claim.sub = '${uid ?? ''}'`)
  try {
    const names = Object.keys(args)
    const r = await db.query(`select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`, names.map((n) => args[n]))
    return [200, r.rows[0].r]
  } catch (e) {
    const status = e.code?.startsWith('PT') ? Number(e.code.slice(2)) : { 28000: 403, 42501: 403, 42883: 404 }[e.code] ?? 400
    return [status, { code: e.code, message: e.message }]
  } finally { await db.exec(`reset role; set request.jwt.claim.sub = ''`) }
})
const session = (id) => ({ access_token: `token-${id}`, refresh_token: `refresh-${id}`, expires_in: 3600, user: { id, is_anonymous: true } })
const whoIs = async (auth) => {
  const id = String(auth ?? '').match(/^Bearer token-([0-9a-f-]{36})$/)?.[1]
  return id && (await alone(() => db.query('select 1 from auth.users where id = $1', [id]))).rows.length ? id : null
}

// настоящая функция tutor, запросы к базе и ИИ направлены сюда же
let tutor
const secrets = { AI_API_KEY: 'k', SUPABASE_URL: home, SUPABASE_SERVICE_ROLE_KEY: 'service', AI_BASE_URL: `${home}/fake-ai`, LIMIT_PERSON: '3' }
globalThis.Deno = { env: { get: (k) => secrets[k] }, serve: (h) => { tutor = h } }
await import('../../supabase/functions/tutor/index.ts')

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json' }
createServer(async (req, res) => {
  const url = new URL(req.url, home)
  const send = (status, body, type = 'application/json') => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body ?? null) : body) }
  let raw = ''
  for await (const part of req) raw += part
  const body = raw ? JSON.parse(raw) : {}
  const path = url.pathname
  try {
    if (path === '/auth/v1/signup') return send(200, session((await alone(() => db.query('insert into auth.users default values returning id'))).rows[0].id))
    if (path === '/auth/v1/token') {
      const id = body.refresh_token?.slice(8)
      return (await whoIs(`Bearer token-${id}`)) ? send(200, session(id)) : send(400, { error: 'invalid_grant' })
    }
    if (path === '/auth/v1/user') { const id = await whoIs(req.headers.authorization); return id ? send(200, { id }) : send(401, {}) }
    if (path.startsWith('/rest/v1/rpc/')) {
      const fn = path.slice(13)
      if (!/^akyl_\w+$/.test(fn)) return send(404, {})
      if (req.headers.apikey === 'service') return send(...await rpc('service_role', null, fn, body))
      const id = await whoIs(req.headers.authorization)
      return id ? send(...await rpc('authenticated', id, fn, body)) : send(401, { message: 'JWT expired' })
    }
    if (path === '/functions/v1/tutor') {
      const r = await tutor(new Request(url, { method: req.method, headers: req.headers, ...(raw ? { body: raw } : {}) }))
      return send(r.status, await r.text(), 'application/json; charset=utf-8')
    }
    if (path === '/fake-ai/messages') return send(200, { content: [{ type: 'text', text: `Наводящий вопрос на «${body.messages.at(-1).content}»` }] })
    if (path === '/config.js') return send(200, `export default { SUPABASE_URL: '${home}', SUPABASE_KEY: 'sb_publishable_test', SITE_URL: '${home}/', REPO_URL: '#' }`, TYPES['.js'])
    const file = normalize(path === '/' ? '/index.html' : path)
    return send(200, await readFile(join(root, file)), TYPES[extname(file)] ?? 'text/plain')
  } catch (e) { send(e.code === 'ENOENT' ? 404 : 500, String(e), 'text/plain') }
}).listen(port, '127.0.0.1', () => console.log(`готово: ${home}`))
