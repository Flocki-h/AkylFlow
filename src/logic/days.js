// Дни считаем по часам ученика. День записан строкой '2027-01-18'.
let shiftDays = 0 // только для демо: «следующий день»
export const setShift = (n) => { shiftDays = Number(n) || 0 }

export const now = () => {
  const d = new Date()
  if (shiftDays) d.setDate(d.getDate() + shiftDays)
  return d
}
const pad = (n) => String(n).padStart(2, '0')
export const dayKey = (d = now()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const utc = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
export const addDays = (key, n) => {
  const d = new Date(utc(key) + n * 86400000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}
/** Сколько дней от a до b: diffDays('2027-01-18', '2027-01-20') = 2 */
export const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 86400000)
/** Понедельник = 0 … воскресенье = 6 */
export const weekday = (key) => (new Date(utc(key)).getUTCDay() + 6) % 7

export const msUntilMidnight = (d = now()) => {
  const m = new Date(d)
  m.setHours(24, 0, 0, 0)
  return m - d
}

export const plural = (n, one, few, many) => {
  const a = Math.abs(n) % 10
  const b = Math.abs(n) % 100
  if (a === 1 && b !== 11) return one
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few
  return many
}
export const count = (n, one, few, many) => `${n} ${plural(n, one, few, many)}`
export const daysText = (n) => count(n, 'день', 'дня', 'дней')

export const duration = (ms) => {
  const min = Math.max(0, Math.floor(ms / 60000))
  const h = Math.floor(min / 60)
  return h ? `${h} ч ${min % 60} мин` : `${min} мин`
}
export const clock = (seconds) => {
  const s = Math.max(0, Math.round(seconds))
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`
}
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
export const dateText = (key) => {
  const [, m, d] = key.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]}`
}
