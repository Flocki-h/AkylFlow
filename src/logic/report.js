// Отчёт по группе. Сервер отдаёт сырые данные, считаем здесь: так расчёт можно проверить тестами.
import { addDays, diffDays } from './days.js'

const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null)
export const round1 = (n) => (n === null ? null : Math.round(n * 10) / 10)
export const signed = (n) => (n === null ? '–' : `${n > 0 ? '+' : ''}${String(round1(n)).replace('.', ',')}`)

/** Кто кликает наугад: меньше 5 секунд на задачу и мало верных. */
const looksRandom = (sec, share) => sec !== null && sec < 5 && share !== null && share < 0.45

export function memberRow(m, today) {
  const events = m.events ?? []
  const lessons = events.filter((e) => e.kind === 'lesson')
  const tests = Object.fromEntries(events.filter((e) => e.kind === 'test').map((e) => [e.ref, e]))
  const answered = lessons.reduce((a, e) => a + e.total, 0)
  const right = lessons.reduce((a, e) => a + e.right, 0)
  const seconds = lessons.reduce((a, e) => a + e.seconds, 0)
  const days = [...(m.active_days ?? [])].sort()
  const last = days[days.length - 1] ?? null
  const perTask = answered ? seconds / answered : null
  const share = answered ? right / answered : null
  return {
    id: m.id, name: m.name, group: m.group, joined: m.joined, days, last,
    lessons: lessons.length,
    today: days.includes(today),
    silent: last ? diffDays(last, today) : diffDays(m.joined, today), // сколько дней молчит
    share, perTask, random: looksRandom(perTask, share),
    before: tests.before ?? null, after: tests.after ?? null,
    gain: tests.before && tests.after ? tests.after.right - tests.before.right : null,
  }
}

export function groupReport(members, today, start) {
  const rows = members.map((m) => memberRow(m, today))
  const first = start ?? rows.map((r) => r.joined).sort()[0] ?? today
  const day = Math.max(1, diffDays(first, today) + 1)
  const gains = rows.filter((r) => r.gain !== null).map((r) => r.gain)
  const topics = {}
  const misses = {}
  for (const m of members) for (const e of m.events ?? []) {
    if (e.kind === 'lesson' || e.kind === 'test') {
      for (const [k, [ok, all]] of Object.entries(e.by ?? {})) {
        topics[k] ??= [0, 0]
        topics[k][0] += ok
        topics[k][1] += all
      }
      for (const id of e.missed ?? []) misses[id] = (misses[id] ?? 0) + 1
    }
  }
  return {
    rows: rows.sort((a, b) => b.days.length - a.days.length || b.lessons - a.lessons || a.name.localeCompare(b.name, 'ru')),
    total: rows.length,
    first, day,
    today: rows.filter((r) => r.today).length,
    alive: rows.filter((r) => r.days.some((d) => d >= addDays(today, -1))).length, // занимались сегодня или вчера
    before: rows.filter((r) => r.before).length,
    after: rows.filter((r) => r.after).length,
    avgBefore: avg(rows.filter((r) => r.before).map((r) => r.before.right)),
    avgAfter: avg(rows.filter((r) => r.after).map((r) => r.after.right)),
    gain: avg(gains),
    gainFrom: gains.length,
    topics: Object.entries(topics).map(([kind, [ok, all]]) => ({ kind, ok, all, share: ok / all })).sort((a, b) => a.share - b.share),
    hardest: Object.entries(misses).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ id, n })),
  }
}

const mark = (e) => (e ? `${e.right}/${e.total}` : '–')
export function reportText(r, today, title = '') {
  const lines = [
    `AkylFlow${title ? `, ${title}` : ''}: день ${r.day}`,
    `Занимались сегодня: ${r.today} из ${r.total}`,
    `Мини-тест до: ${r.before} чел., средний балл ${r.avgBefore === null ? '–' : round1(r.avgBefore)}`,
    `Мини-тест после: ${r.after} чел., средний балл ${r.avgAfter === null ? '–' : round1(r.avgAfter)}`,
    `Средний прирост: ${signed(r.gain)} (сдали оба теста: ${r.gainFrom})`,
    '',
    ...r.rows.map((x) => `${x.name}: дней ${x.days.length}, уроков ${x.lessons}, тест ${mark(x.before)} → ${mark(x.after)}`),
  ]
  return lines.join('\n')
}
export function reminderText(r, url) {
  const names = r.rows.filter((x) => !x.today).map((x) => x.name)
  if (!names.length) return 'Сегодня позанимались все. Красавцы! 🔥'
  return `Огонёк ждёт до полуночи 🔥\nСегодня ещё не занимались: ${names.join(', ')}.\nУрок на 5 минут: ${url}`
}
export function reportCsv(r) {
  const cell = (v) => {
    let s = v === null || v === undefined ? '' : String(v)
    if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}` // имя вида «=СУММ(…)» не должно стать формулой
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const head = ['Имя', 'Группа', 'Дней занимался', 'Уроков', 'Последний день', 'Верно с первого раза, %', 'Секунд на задачу', 'Тест до', 'Форма', 'Тест после', 'Форма', 'Прирост']
  const body = r.rows.map((x) => [
    x.name, x.group, x.days.length, x.lessons, x.last,
    x.share === null ? null : Math.round(x.share * 100), x.perTask === null ? null : Math.round(x.perTask),
    x.before?.right, x.before?.form, x.after?.right, x.after?.form, x.gain,
  ])
  return '\ufeff' + [head, ...body].map((row) => row.map(cell).join(';')).join('\r\n')
}
