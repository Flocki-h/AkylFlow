// Работа без интернета: сначала сеть, а если её нет или она молчит 3 секунды, то сохранённая копия.
const CACHE = 'akylflow-1'
const FILES = [
  './', 'config.js', 'manifest.webmanifest', 'vendor/preact-htm.js',
  'assets/fonts/nunito-cyrillic-wght-normal.woff2', 'assets/fonts/nunito-cyrillic-ext-wght-normal.woff2', 'assets/fonts/nunito-latin-wght-normal.woff2',
  'assets/icons/icon.svg', 'assets/icons/icon-192.png',
  'src/styles.css', 'src/main.js', 'src/store.js', 'src/api.js', 'src/demo.js', 'src/text.js',
  'src/content/index.js', 'src/content/make.js', 'src/content/lessons.js', 'src/content/forms.js', 'src/content/passages.js',
  'src/logic/days.js', 'src/logic/exam.js', 'src/logic/plan.js', 'src/logic/progress.js', 'src/logic/report.js', 'src/logic/session.js', 'src/logic/streak.js',
  'src/ui/check.js', 'src/ui/exam.js', 'src/ui/home.js', 'src/ui/kit.js', 'src/ui/lesson.js', 'src/ui/onboarding.js', 'src/ui/people.js', 'src/ui/profile.js', 'src/ui/share.js', 'src/ui/task.js', 'src/ui/tutor.js',
]
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('akylflow-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
))
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  const page = e.request.mode === 'navigate'
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    const key = page ? './' : e.request
    const saved = await cache.match(key, { ignoreSearch: true })
    const net = fetch(e.request).then((r) => { if (r.ok) cache.put(key, r.clone()); return r })
    if (!saved) return net
    net.catch(() => {})
    return Promise.race([net, new Promise((done) => setTimeout(() => done(saved), 3000))]).catch(() => saved)
  })())
})
