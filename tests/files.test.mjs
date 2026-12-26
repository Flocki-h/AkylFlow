// Проверка самих файлов: список для работы без интернета полный, секретов нет.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const walk = (dir) => readdirSync(join(root, dir)).flatMap((f) => {
  const p = join(dir, f)
  return ['.git', 'node_modules'].includes(f) ? [] : statSync(join(root, p)).isDirectory() ? walk(p) : [p]
})
const files = walk('.')

test('service worker знает все файлы сайта', () => {
  const listed = [...readFileSync(join(root, 'sw.js'), 'utf8').matchAll(/'([^']+\.(?:js|css|woff2|webmanifest|svg|png))'/g)].map((m) => m[1])
  for (const f of listed) assert.ok(existsSync(join(root, f)), `в sw.js лишний ${f}`)
  for (const f of files.filter((x) => /^src\/.*\.(js|css)$/.test(x))) assert.ok(listed.includes(f), `в sw.js не хватает ${f}`)
})
test('в проекте нет секретных ключей', () => {
  for (const f of files.filter((x) => /\.(js|mjs|ts|json|md|sql|html|toml|py|sh)$/.test(x))) {
    const text = readFileSync(join(root, f), 'utf8')
    assert.doesNotMatch(text, /sb_secret_[A-Za-z0-9]{10,}|sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|eyJhbGciOi[\w-]{20,}/, f)
  }
})
test('каждый import ведёт на существующий файл', () => {
  for (const f of files.filter((x) => /^(src|tools|supabase)\/.*\.(js|mjs|ts)$/.test(x))) {
    for (const [, path] of readFileSync(join(root, f), 'utf8').matchAll(/^(?:import|export)[^;\n]* from '(\.[^']+)'/gm)) assert.ok(existsSync(join(root, f, '..', path)), `${f} → ${path}`)
  }
})
