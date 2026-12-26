// Общие детали экрана: огонёк, значки, окна, звуки.
import { html, useEffect, useRef, useState } from '../../vendor/preact-htm.js'

/* ---------- огонёк ---------- */
export const FLAME = 'M33 2C36 14 52 24 56 42C60 62 48 78 32 78C16 78 5 65 7 48C8 39 13 33 17 25C19 31 22 35 26 37C24 24 27 11 33 2Z'
export const CORE = 'M33 40C35 48 44 53 44 63C44 72 39 77 32 77C25 77 20 71 21 63C21.5 57 26 54 28 48C29.5 51 31 52.5 32.5 53C31.5 48 32 44 33 40Z'
export const FLAME_COLORS = {
  off: ['#cfcbe0', '#a8a2c0', '#ece9f6'],
  spark: ['#ffd166', '#ff9f1c', '#fff4c2'],
  fire: ['#ffbe0b', '#fb5607', '#ffe45e'],
  blaze: ['#ff6f91', '#c9184a', '#ffd0dc'],
  legend: ['#c77dff', '#5a189a', '#f0d9ff'],
}
let flameId = 0
export function Flame({ tier = 'fire', size = 64, still = false }) {
  const [id] = useState(() => `f${++flameId}`)
  const [top, bottom, core] = FLAME_COLORS[tier]
  return html`<svg class=${`flame ${tier}${still || tier === 'off' ? '' : ' alive'}`} width=${size} height=${size * 1.25} viewBox="0 0 64 80" aria-hidden="true">
    <defs><linearGradient id=${id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color=${top} /><stop offset="1" stop-color=${bottom} /></linearGradient></defs>
    <path d=${FLAME} fill=${`url(#${id})`} /><path class="core" d=${CORE} fill=${core} />
  </svg>`
}

/* ---------- значки ---------- */
const ICONS = {
  home: 'M3 20 9.5 8l4 7 2.5-4 5 9zM17 5.5a1.6 1.6 0 1 0 0-.1',
  flame: 'M12.5 2.5c.6 3.4 5.5 5.6 6.2 10.2.8 5-2.700 8.800-6.700 8.800s-7.300-3.300-6.800-7.800c.3-2.300 1.500-3.700 2.400-5.600.5 1.400 1.300 2.300 2.300 2.800-.4-3.300.8-6.400 2.600-8.400z',
  people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.300a3.500 3.500 0 0 1 0 6.500M18 14.500c2.100.8 3.500 2.800 3.500 5.500',
  person: 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c0-4 3.300-6.500 7.500-6.500s7.500 2.500 7.500 6.500',
  snow: 'M12 2.500v19M3.800 7.200l16.400 9.500M20.200 7.200 3.800 16.700M12 6 9.800 3.900M12 6l2.200-2.100M12 18l-2.200 2.100M12 18l2.200 2.100',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500 13.400 10.400l3.100.4-2.300 2.200.6 3.100-2.800-1.500-2.800 1.500.6-3.100-2.300-2.200 3.100-.4z',
  chest: 'M3.500 10.500h17v9h-17zM3.500 10.500c0-3.500 1.800-6 4.500-6h8c2.700 0 4.500 2.500 4.500 6M10 10.500h4v4h-4z',
  lock: 'M6 11h12v9.500H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  check: 'm5 12.500 4.500 4.500L19 7.500',
  close: 'M6 6l12 12M18 6 6 18',
  chat: 'M4 5h16v11h-9l-4.500 4v-4H4zM8 9.500h8M8 12.500h5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5.300l3.300 2',
  share: 'M12 15V3.500M7.500 8 12 3.500 16.500 8M5 12.500v8h14v-8',
  copy: 'M9 9h11v11.500H9zM15 5.500V3.500H4V15h2',
  next: 'm9 5 7 7-7 7',
  back: 'm15 5-7 7 7 7',
  repeat: 'M4 12a8 8 0 0 1 14-5.300L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.300L4 15M4 20v-5h5',
  flag: 'M6 21.500V3.500M6 4.500h12l-3 4 3 4H6',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4',
  chart: 'M4 20.500h16M7 17v-5M12 17V6M17 17v-8',
  down: 'M12 4v11.500M7.500 11l4.500 4.500 4.500-4.500M5 20h14',
  trash: 'M5 7h14M9.500 7V4.500h5V7M7 7l1 13.500h8L17 7',
  text: 'M5 6h14M5 10h14M5 14h14M5 18h9',
}
export const Icon = ({ name, size = 22 }) => html`<svg class="icon" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[name]} /></svg>`

/* ---------- кнопка «назад» закрывает урок или окно, а не сайт ---------- */
// На каждый открытый слой в истории браузера лежит одна запись. Сверяем их разом, после перерисовки:
// когда урок сменяется экраном итога, история не меняется вообще.
const layers = []
let moving = false // браузер ещё выполняет наш переход, history.state пока старый
let timer = null
const depth = () => history.state?.layer ?? 0
if (depth()) history.replaceState({ layer: 0 }, '')
function align() {
  timer ??= setTimeout(() => {
    timer = null
    if (moving) return // сверим ещё раз, когда переход закончится
    const have = depth()
    for (let i = have + 1; i <= layers.length; i++) history.pushState({ layer: i }, '')
    if (layers.length < have) { moving = true; history.go(layers.length - have) }
  }, 0)
}
addEventListener('popstate', () => {
  if (moving) { moving = false; align(); return }
  while (layers.length > depth()) layers.pop().close.current()
})
export function useBack(close) {
  const ref = useRef(close)
  ref.current = close
  useEffect(() => {
    const layer = { close: ref }
    layers.push(layer)
    align()
    return () => {
      const i = layers.indexOf(layer)
      if (i >= 0) layers.splice(i, 1)
      align()
    }
  }, [])
}

/* ---------- окно снизу ---------- */
export function Sheet({ title, onClose, children, wide = false }) {
  useBack(onClose)
  const box = useRef()
  useEffect(() => {
    const was = document.activeElement
    box.current?.focus()
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    addEventListener('keydown', key)
    return () => { removeEventListener('keydown', key); was?.focus?.() }
  }, [])
  return html`<div class="veil" onClick=${(e) => e.target === e.currentTarget && onClose()}>
    <section class=${`sheet${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label=${title} tabindex="-1" ref=${box}>
      <header><h2>${title}</h2><button class="icon-btn" onClick=${onClose} aria-label="Закрыть"><${Icon} name="close" /></button></header>
      ${children}
    </section>
  </div>`
}

/* ---------- короткие сообщения ---------- */
let showToast = () => {}
export const toast = (text) => showToast(text)
export function Toasts() {
  const [msg, setMsg] = useState(null)
  showToast = (text) => setMsg({ text, id: Math.random() })
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 3200)
    return () => clearTimeout(t)
  }, [msg])
  return html`<div class="toast-area" role="status" aria-live="polite">${msg && html`<div class="toast" key=${msg.id}>${msg.text}</div>`}</div>`
}

export const Ring = ({ share, size = 56, children }) => html`<div class="ring" style=${`--p:${Math.max(0, Math.min(1, share))};--s:${size}px`}><span>${children}</span></div>`
export const initial = (name) => (name ?? '').trim().slice(0, 1).toUpperCase() || '?'

export async function copyText(text, done = 'Скопировано') {
  try {
    await navigator.clipboard.writeText(text)
    toast(done)
  } catch {
    prompt('Скопируй текст:', text)
  }
}
export async function shareText(text, url) {
  if (navigator.share) {
    try { await navigator.share({ text, ...(url ? { url } : {}) }); return } catch (e) { if (e.name === 'AbortError') return }
  }
  copyText(url ? `${text}\n${url}` : text, 'Скопировано, отправь в чат')
}
export function saveFile(name, blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

/* ---------- звук и вибрация ---------- */
let audio = null
let soundOn = true
export const setSound = (on) => { soundOn = on }
function notes(list, { step = 0.09, type = 'sine', volume = 0.1 } = {}) {
  if (!soundOn) return
  try {
    audio ??= new (window.AudioContext ?? window.webkitAudioContext)()
    if (audio.state === 'suspended') audio.resume()
    list.forEach((freq, i) => {
      const at = audio.currentTime + i * step
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.type = type
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(volume, at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + step * 1.9)
      osc.connect(gain).connect(audio.destination)
      osc.start(at)
      osc.stop(at + step * 2)
    })
  } catch { /* звука нет, и ладно */ }
}
const buzz = (p) => { if (soundOn) try { navigator.vibrate?.(p) } catch { /* нет вибрации */ } }
export const sound = {
  right: () => { notes([660, 880]); buzz(15) },
  combo: () => { notes([660, 880, 1175], { step: 0.07 }); buzz([15, 30, 15]) },
  wrong: () => { notes([220, 185], { step: 0.11, type: 'triangle' }); buzz(50) },
  streak: () => { notes([523, 659, 784, 1047], { step: 0.11, type: 'triangle' }); buzz([30, 40, 30, 40, 80]) },
  chest: () => { notes([392, 523, 659, 784, 1047], { step: 0.07, type: 'triangle' }); buzz([20, 30, 90]) },
}

export function Sparks({ count = 26 }) {
  const [list] = useState(() => Array.from({ length: count }, (_, i) => ({
    x: Math.random() * 100, d: Math.random() * 0.7, t: 1.6 + Math.random() * 1.6, s: 3 + Math.random() * 6, dx: (Math.random() - 0.5) * 90, c: ['#ffbe0b', '#fb5607', '#ff6f91', '#ffe45e'][i % 4],
  })))
  return html`<div class="sparks" aria-hidden="true">${list.map((p) => html`<i style=${`left:${p.x}%;width:${p.s}px;height:${p.s}px;background:${p.c};animation-delay:${p.d}s;animation-duration:${p.t}s;--dx:${p.dx}px`} />`)}</div>`
}
