// Прогресс ученика: что меняется после урока, повторения и мини-теста. Чистые функции, без экрана и сети.
import { addDays } from './days.js'
import { COINS_CLEAN, COINS_LESSON, dueReview, sessionScore, shuffled, updateBest, updateReview } from './session.js'
import { DAY_TASKS, MAX_FREEZES, markActive, settle } from './streak.js'

export const DAY_GOAL = 40
export const REVIEW_PER_DAY = 6
export const TRAIN_SIZE = 6
const COINS_TEST = 30
const XP_PER_TEST_POINT = 2

export const freshState = (rnd = Math.random) => ({
  v: 2,
  name: '', onboarded: false, startedDay: null,
  order: rnd() < 0.5 ? 0 : 1, // с какой формы мини-теста начинает: 0 = А, 1 = Б
  xp: 0, coins: 0, xpByDay: {}, tasksByDay: {},
  activeDays: [], frozenDays: [], streak: 0, longest: 0, lastActive: null, lostStreak: 0, lostDay: null, freezes: 1,
  lessons: {}, best: {}, review: {}, clean: 0,
  tests: {}, session: null, chestDay: null,
  outbox: [], invite: null, restore: null, group: null,
  sound: true,
})

const addTo = (map, key, n) => ({ ...map, [key]: (map[key] ?? 0) + n })

function addWork(state, { today, tasks, xp, coins }) {
  let s = { ...state, xp: state.xp + xp, coins: state.coins + coins, tasksByDay: addTo(state.tasksByDay, today, tasks) }
  if (xp) s.xpByDay = addTo(s.xpByDay, today, xp)
  if (s.tasksByDay[today] >= DAY_TASKS) return markActive(s, today)
  return [s, false]
}

const byKind = (results, getTask) => {
  const by = {}
  for (const [id, r] of Object.entries(results)) {
    const k = getTask(id).kind
    by[k] ??= [0, 0]
    by[k][1]++
    if (r === 'first') by[k][0]++
  }
  return by
}

/** Возвращает [состояние, итог для экрана]. */
export function finishSession(state, session, { today, seconds, getTask }) {
  const score = sessionScore(session)
  const isLesson = session.mode === 'lesson' && !state.lessons[session.ref]
  const coins = isLesson ? COINS_LESSON + (score.clean ? COINS_CLEAN : 0) : 0
  const [worked, extended] = addWork(settle(state, today), { today, tasks: session.total, xp: score.xp, coins })
  const by = byKind(session.results, getTask)
  const base = { day: today, right: score.right, total: score.total, seconds: Math.round(seconds), by, missed: score.missed }
  const s = {
    ...worked,
    session: null,
    best: updateBest(state.best, session.results),
    review: updateReview(state.review, session.results, today),
    clean: state.clean + (isLesson && score.clean ? 1 : 0),
  }
  if (isLesson) s.lessons = { ...s.lessons, [session.ref]: { day: today, right: score.right, total: score.total, seconds: base.seconds } }
  const event = isLesson
    ? { kind: 'lesson', ref: session.ref, ...base }
    : { kind: 'review', ref: `${today}#${session.startedAt}`, ...base }
  s.outbox = [...s.outbox, event]
  return [s, { ...score, mode: session.mode, ref: session.ref, coins, extended, streak: s.streak, bestCombo: session.bestCombo }]
}

/** 0 = трудно, 1 = в самый раз, 2 = легко */
export const rateLesson = (s, id, feel) => ({
  ...s,
  lessons: { ...s.lessons, [id]: { ...s.lessons[id], feel } },
  outbox: [...s.outbox.filter((e) => !(e.kind === 'feel' && e.ref === id)), { kind: 'feel', ref: id, day: s.lessons[id].day, right: feel, total: 2, seconds: 0, by: {}, missed: [] }],
})

export function finishTest(state, exam, { today }) {
  const answered = exam.ids.length - exam.ids.filter((id) => exam.answers[id] === undefined).length
  const xp = exam.right * XP_PER_TEST_POINT
  const [worked, extended] = addWork(settle(state, today), { today, tasks: answered, xp, coins: COINS_TEST })
  // Ошибки теста возвращаются по 5 в день, чтобы не завалить ученика сразу.
  const review = { ...state.review }
  exam.missed.forEach((id, i) => { review[id] ??= { due: addDays(today, 1 + Math.floor(i / 5)), step: 0 } })
  const s = {
    ...worked, review,
    tests: { ...state.tests, [exam.which]: exam },
    outbox: [...worked.outbox, {
      kind: 'test', ref: exam.which, form: exam.form, day: today, right: exam.right, total: exam.total,
      seconds: Math.round(exam.seconds), by: exam.by, missed: exam.missed,
    }],
  }
  return [s, { xp, coins: COINS_TEST, extended, streak: s.streak }]
}

export const reviewToday = (s, today) => dueReview(s.review, today).slice(0, REVIEW_PER_DAY)

/** Тренировка вперемешку из пройденных уроков: сначала то, что ещё не решено с первого раза. */
export function trainIds(s, lessons, rnd = Math.random) {
  const ids = lessons.filter((l) => s.lessons[l.id]).flatMap((l) => l.tasks.filter((t) => t.kind !== 'reading').map((t) => t.id))
  const weak = shuffled(ids.filter((id) => (s.best[id] ?? 0) < 2), rnd)
  const strong = shuffled(ids.filter((id) => (s.best[id] ?? 0) >= 2), rnd)
  return [...weak, ...strong].slice(0, TRAIN_SIZE)
}

/** Сундук дня: одна награда после дневной цели. */
export const chestReady = (s, today) => (s.xpByDay[today] ?? 0) >= DAY_GOAL && s.chestDay !== today
export function openChest(s, today, rnd = Math.random()) {
  if (!chestReady(s, today)) return [s, null]
  if (rnd < 0.12 && s.freezes < MAX_FREEZES) return [{ ...s, freezes: s.freezes + 1, chestDay: today }, { freeze: true }]
  const coins = 10 + Math.floor(rnd * 31)
  return [{ ...s, coins: s.coins + coins, chestDay: today }, { coins }]
}

export function achievements(s, friendStreak = 0) {
  const row = (id, title, about, have, need) => ({ id, title, about, have: Math.min(have, need), need, done: have >= need })
  const gain = s.tests.after?.right !== undefined && s.tests.before?.right !== undefined ? s.tests.after.right - s.tests.before.right : 0
  return [
    row('first', 'Первая искра', 'Засчитан первый день', s.activeDays.length, 1),
    row('three', 'Разгорелось', '3 дня подряд', s.longest, 3),
    row('week', 'Неделя огня', '7 дней подряд', s.longest, 7),
    row('two', 'Две недели', '14 дней подряд', s.longest, 14),
    row('clean', 'Снайпер', '3 урока без ошибок', s.clean, 3),
    row('half', 'Середина тропы', '8 уроков из 15', Object.keys(s.lessons).length, 8),
    row('all', 'До перевала', 'Все 15 уроков', Object.keys(s.lessons).length, 15),
    row('friend', 'Не один', 'Общий огонёк с другом 3 дня', friendStreak, 3),
    row('gain', 'Рост', 'Второй тест лучше первого на 3', gain, 3),
  ]
}
