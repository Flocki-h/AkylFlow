// Картинка «мой огонёк» 1080 × 1920 для сторис.
import { plural } from '../logic/days.js'
import { tier } from '../logic/streak.js'
import { CORE, FLAME, FLAME_COLORS, saveFile, toast } from './kit.js'

async function draw({ name, streak, url }) {
  const W = 1080
  const H = 1920
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const g = c.getContext('2d')
  await Promise.all([document.fonts.load('900 300px Nunito', '7'), document.fonts.load('800 60px Nunito', 'день')]).catch(() => {})
  const t = tier(streak)
  const [top, bottom, core] = FLAME_COLORS[t.id === 'off' ? 'fire' : t.id]
  const gradient = (x1, y1, x2, y2, ...stops) => { const f = g.createLinearGradient(x1, y1, x2, y2); stops.forEach(([p, col]) => f.addColorStop(p, col)); return f }
  g.fillStyle = gradient(0, 0, W * 0.4, H, [0, '#17102f'], [0.6, '#2a1440'], [1, '#6b230f'])
  g.fillRect(0, 0, W, H)
  const glow = g.createRadialGradient(W / 2, 800, 40, W / 2, 800, 640)
  glow.addColorStop(0, `${bottom}b0`)
  glow.addColorStop(1, `${bottom}00`)
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)
  const k = 9.2
  g.save()
  g.translate(W / 2 - 32 * k, 400)
  g.scale(k, k)
  g.fillStyle = gradient(0, 0, 0, 80, [0, top], [1, bottom])
  g.fill(new Path2D(FLAME))
  g.fillStyle = core
  g.fill(new Path2D(CORE))
  g.restore()
  g.textAlign = 'center'
  const write = (text, y, size, weight, color) => {
    g.fillStyle = color
    let s = size
    do g.font = `${weight} ${s}px Nunito, system-ui, sans-serif`; while (g.measureText(text).width > W - 140 && --s > 24)
    g.fillText(text, W / 2, y)
  }
  write('AkylFlow', 220, 76, 900, '#fff')
  write(String(streak), 1440, 320, 900, '#fff')
  write(`${plural(streak, 'день', 'дня', 'дней')} подряд`, 1545, 74, 800, top)
  write(`${name} готовится к ОРТ каждый день`, 1650, 50, 700, 'rgba(255,255,255,.86)')
  write(url.replace(/^https?:\/\//, '').replace(/[#?].*$/, '').replace(/\/$/, ''), 1800, 42, 700, 'rgba(255,255,255,.62)')
  return new Promise((done) => c.toBlob(done, 'image/png'))
}
export async function shareStreak(state, url) {
  const blob = await draw({ name: state.name, streak: state.streak, url })
  const file = new File([blob], 'akylflow-ogonek.png', { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return } catch (e) { if (e.name === 'AbortError') return }
  }
  saveFile(file.name, blob)
  toast('Картинка сохранена, выложи её в сторис')
}
