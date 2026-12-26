// Что открыто сегодня. Каждый день открывается один новый урок; пропущенные можно догнать.
import { addDays, diffDays } from './days.js'

export const TEST_DAY = 14 // итоговый мини-тест открывается на 14-й день

/** Какой сегодня день занятий, начиная с 1 */
export const dayNumber = (s, today) => Math.max(1, diffDays(s.startedDay, today) + 1)

export function lessonPlan(s, lessons, today) {
  const day = dayNumber(s, today)
  const doneCount = lessons.filter((l) => s.lessons[l.id]).length
  let nextFound = false
  const items = lessons.map((lesson, i) => {
    if (s.lessons[lesson.id]) return { lesson, status: 'done' }
    if (i < day && !nextFound) { nextFound = true; return { lesson, status: 'current' } }
    if (i < day) return { lesson, status: 'waiting' }                       // откроется после предыдущего
    return { lesson, status: 'locked', opens: addDays(s.startedDay, i) }    // откроется в свой день
  })
  const current = items.find((x) => x.status === 'current')?.lesson ?? null
  return { items, current, day, doneCount, all: doneCount === lessons.length, behind: Math.max(0, Math.min(day, lessons.length) - doneCount) }
}

/** Первый тест доступен сразу, второй с 14-го дня. */
export function testPlan(s, today) {
  const opens = addDays(s.startedDay, TEST_DAY - 1)
  const before = s.tests.before?.status ?? 'open'
  const after = s.tests.after?.status ?? (today >= opens ? 'open' : 'locked')
  return { before, after, opens }
}
/** Половина учеников начинает с формы А, половина с формы Б: тогда разница в сложности форм не портит средний прирост. */
export const formFor = (s, which) => ((which === 'before') === (s.order === 0) ? 'A' : 'B')
