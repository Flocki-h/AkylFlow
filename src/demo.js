// Демо для показа (адрес сайта с ?demo): выдуманные имена и числа. Живёт отдельно и не трогает настоящий прогресс.
import { FORMS, LESSONS } from './content/index.js'
import { addDays } from './logic/days.js'
import { freshState } from './logic/progress.js'

const spread = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const NAMES = ['Айгерим', 'Бекзат', 'Жылдыз', 'Тимур', 'Нургуль', 'Эрлан', 'Асель', 'Данияр', 'Мээрим', 'Алихан', 'Чолпон', 'Санжар', 'Диана', 'Азамат', 'Бегимай']

const testResult = (which, form, day, right, rnd) => {
  const ids = FORMS[form].map((t) => t.id)
  const missed = [...ids].sort(() => rnd() - 0.5).slice(0, 30 - right)
  const by = {}
  for (const t of FORMS[form]) {
    by[t.kind] ??= [0, 0]
    by[t.kind][1]++
    if (!missed.includes(t.id)) by[t.kind][0]++
  }
  return { which, form, day, finishedDay: day, startedAt: 0, finishedAt: 0, status: 'done', ids, orders: {}, answers: {}, at: 0, seconds: 1900, right, total: 30, by, missed }
}

export function demoState(today) {
  const rnd = spread(11)
  const started = addDays(today, -9)
  const days = Array.from({ length: 9 }, (_, i) => addDays(started, i))
  const lessons = Object.fromEntries(LESSONS.slice(0, 9).map((l, i) => [l.id, { day: days[i], right: 3 + Math.floor(rnd() * 4), total: 6, seconds: 260 }]))
  return {
    ...freshState(() => 0.1), name: 'Пример', onboarded: true, startedDay: started, order: 0,
    xp: 610, coins: 95, clean: 2, streak: 9, longest: 9, lastActive: addDays(today, -1), activeDays: days,
    xpByDay: Object.fromEntries(days.map((d) => [d, 45 + Math.floor(rnd() * 25)])),
    lessons, review: { 'cmp-3': { due: today, step: 0 }, 'ana-5': { due: today, step: 0 }, 'mat-6': { due: today, step: 1 } },
    tests: { before: testResult('before', 'A', started, 14, rnd) },
    group: { title: 'Пример группы', code: 'DEMO42' },
  }
}

export function demoPeople(today) {
  const rnd = spread(5)
  const people = NAMES.slice(0, 4).map((name, i) => {
    const days = Array.from({ length: 10 }, (_, k) => addDays(today, -k)).filter((_, k) => (i === 2 ? k > 0 && k < 7 : i === 3 ? k > 2 : rnd() < 0.93))
    return {
      id: `demo-${i}`, name, friend: i < 3, mate: true, nudged: false, lessons: days.length, active_days: days,
      streak: days.length, xp_by_day: Object.fromEntries(days.map((d) => [d, 35 + Math.floor(rnd() * 35)])),
    }
  })
  return { status: 'demo', people, owns: [{ title: 'Пример группы', code: 'DEMO42', size: 15 }], nudges: [] }
}

export function demoReport(today) {
  const rnd = spread(42)
  const start = addDays(today, -13)
  const members = NAMES.map((name, i) => {
    const stays = i < 9 ? 1 : i < 12 ? 0.55 : 0.25
    const days = Array.from({ length: 14 }, (_, k) => addDays(start, k)).filter((_, k) => k === 0 || (k / 13 <= stays + 0.05 && rnd() < 0.9))
    if (stays === 1 && rnd() < 0.8) days.push(today)
    const uniq = [...new Set(days)]
    const form = i % 2 ? 'B' : 'A'
    const before = 9 + Math.floor(rnd() * 10)
    const event = (t) => ({ kind: 'test', ref: t.which, form: t.form, day: t.day, right: t.right, total: 30, seconds: 1700, by: t.by, missed: t.missed })
    const events = uniq.slice(0, 15).map((day, k) => {
      const right = i === 11 ? 1 : 2 + Math.floor(rnd() * 5)
      const l = LESSONS[k]
      return { kind: 'lesson', ref: l.id, day, right, total: 6, seconds: i === 11 ? 18 : 180 + Math.floor(rnd() * 160), by: { [l.kind]: [right, 6] }, missed: [...l.tasks].sort(() => rnd() - 0.5).slice(right).map((t) => t.id) }
    })
    events.push(event(testResult('before', form, start, before, rnd)))
    if (uniq.includes(today)) events.push(event(testResult('after', form === 'A' ? 'B' : 'A', today, Math.min(29, before + 1 + Math.floor(rnd() * 7)), rnd)))
    return { id: `demo-r${i}`, name, joined: start, active_days: uniq, events }
  })
  return [{ code: 'DEMO42', title: 'Пример группы', members }]
}
