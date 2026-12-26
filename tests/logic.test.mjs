import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LESSONS, FORMS, TASKS, getTask } from '../src/content/index.js'
import { addDays, dateText, daysText, diffDays, duration, weekday } from '../src/logic/days.js'
import { answer, EXAM_MINUTES, finishExam, secondsLeft, startExam, tick, unanswered } from '../src/logic/exam.js'
import { formFor, lessonPlan, testPlan } from '../src/logic/plan.js'
import { achievements, chestReady, DAY_GOAL, finishSession, finishTest, freshState, openChest, rateLesson, reviewToday, trainIds } from '../src/logic/progress.js'
import { groupReport, reminderText, reportCsv, reportText } from '../src/logic/report.js'
import { dueReview, next, pick, sessionScore, startSession, updateReview } from '../src/logic/session.js'
import { buyFreeze, canRepair, liveStreak, markActive, repair, settle, sharedStreak, tier, xpWeek } from '../src/logic/streak.js'

const D = '2027-01-18' // понедельник
/** Повторяемые «случайные» числа */
const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const start = (extra = {}) => ({ ...freshState(() => 0.1), onboarded: true, name: 'Тест', startedDay: D, ...extra })
const lesson = LESSONS[0]
const open = (l = lesson, best = {}, mode = 'lesson') => startSession({ mode, ref: l.id, tasks: l.tasks, best, rnd: seeded(7), startedAt: 1 })
/** Проходит занятие: decide(task, номер попытки, повтор ли) → номер ответа */
function play(s, decide) {
  let guard = 0
  while (!s.done) {
    assert.ok(++guard < 500, 'занятие не заканчивается')
    const task = getTask(s.queue[s.at].id)
    if (s.state === 'ask' || s.state === 'hint') s = pick(s, task, decide(task, s.tries.length, s.queue[s.at].again, s))
    else s = next(s, getTask, seeded(guard))
  }
  return s
}
const right = (t) => t.answer
const wrong = (t, n) => t.options.map((_, i) => i).filter((i) => i !== t.answer)[n]

test('дни: переход месяца, года и дня недели', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  assert.equal(diffDays('2027-01-18', '2027-01-31'), 13)
  assert.equal(weekday('2027-01-18'), 0)
  assert.equal(weekday('2027-01-17'), 6)
  assert.deepEqual([1, 2, 5, 11, 21, 22].map(daysText), ['1 день', '2 дня', '5 дней', '11 дней', '21 день', '22 дня'])
  assert.equal(dateText('2027-01-31'), '31 января')
  assert.equal(duration(3 * 3600e3 + 5 * 60e3), '3 ч 5 мин')
})

test('огонёк: растёт по дням, гаснет, заморозка спасает', () => {
  let s = start()
  for (let i = 0; i < 3; i++) [s] = markActive(s, addDays(D, i))
  assert.equal(s.streak, 3)
  assert.equal(markActive(s, addDays(D, 2))[1], false, 'второй раз за день не считается')
  const saved = settle(s, addDays(D, 4)) // пропущен один день, есть одна заморозка
  assert.deepEqual([saved.streak, saved.freezes, saved.frozenDays], [3, 0, [addDays(D, 3)]])
  assert.equal(markActive(saved, addDays(D, 4))[0].streak, 4)
  const lost = settle(s, addDays(D, 5)) // пропущено два дня: заморозки не хватает, она не тратится
  assert.deepEqual([lost.streak, lost.lostStreak, lost.freezes], [0, 3, 1])
  assert.equal(settle(s, addDays(D, 3)).streak, 3, 'вчера занимался: серия жива')
})

test('погасшую серию можно вернуть в тот же день за монеты', () => {
  let s = start({ freezes: 0, coins: 120 })
  for (let i = 0; i < 4; i++) [s] = markActive(s, addDays(D, i))
  const today = addDays(D, 6)
  s = settle(s, today)
  assert.ok(canRepair(s, today))
  const back = repair(s, today)
  assert.deepEqual([back.streak, back.coins], [4, 20])
  assert.equal(markActive(back, today)[0].streak, 5)
  assert.ok(!canRepair(settle(s, addDays(today, 1)), addDays(today, 1)), 'на следующий день уже нельзя')
  assert.equal(repair({ ...s, coins: 50 }, today).streak, 0, 'без монет нельзя')
})

test('заморозки: цена и предел', () => {
  assert.deepEqual([buyFreeze(start({ coins: 60 })).freezes, buyFreeze(start({ coins: 60 })).coins], [2, 10])
  assert.equal(buyFreeze(start({ coins: 500, freezes: 3 })).freezes, 3)
  assert.equal(buyFreeze(start({ coins: 49 })).freezes, 1)
})

test('общий огонёк считается по дням, когда занимались оба', () => {
  const days = (...n) => n.map((i) => addDays(D, i))
  assert.deepEqual(sharedStreak(days(0, 1, 2, 3), days(1, 2, 3), addDays(D, 3)), { streak: 3, today: true })
  assert.deepEqual(sharedStreak(days(0, 1, 2), days(0, 1, 2, 3), addDays(D, 3)), { streak: 3, today: false })
  assert.deepEqual(sharedStreak(days(0, 1), days(0, 1), addDays(D, 3)), { streak: 0, today: false })
  assert.equal(liveStreak({ streak: 9, active_days: days(0) }, addDays(D, 5)), 0)
  assert.equal(xpWeek({ [D]: 5, [addDays(D, 6)]: 7, [addDays(D, 7)]: 1 }, addDays(D, 7)), 8)
  assert.deepEqual([0, 1, 3, 30, 100].map((n) => tier(n).id), ['off', 'spark', 'fire', 'blaze', 'legend'])
})

test('урок без ошибок: 70 XP, 15 монет, день засчитан', () => {
  const s = play(open(), right)
  assert.equal(sessionScore(s).xp, 70)
  const [after, res] = finishSession(start(), s, { today: D, seconds: 200, getTask })
  assert.deepEqual([after.xp, after.coins, after.streak, after.clean], [70, 15, 1, 1])
  assert.deepEqual([res.right, res.total, res.extended, res.clean], [6, 6, true, true])
  assert.deepEqual(after.review, {})
  assert.deepEqual(after.outbox[0].by, { compare: [6, 6] })
})

test('подсказка после первой ошибки, разбор после второй, задача возвращается в конце', () => {
  let s = open()
  const t = getTask(s.queue[0].id)
  s = pick(s, t, wrong(t, 0))
  assert.equal(s.state, 'hint')
  assert.equal(pick(s, t, wrong(t, 0)), s, 'тот же ответ второй раз не считается')
  s = pick(s, t, wrong(t, 1))
  assert.equal(s.state, 'shown')
  assert.equal(pick(s, t, t.answer), s, 'после разбора ответить уже нельзя')
  s = next(s, getTask)
  assert.equal(s.queue.length, 7)
  assert.deepEqual([s.queue[6].id, s.queue[6].again], [t.id, true])
  assert.equal(s.results[t.id], 'missed')
})

test('верно со второй попытки: 3 XP, и задача уходит на повторение завтра', () => {
  const s = play(open(), (t, tries, again) => (again || tries ? t.answer : wrong(t, 0)))
  assert.equal(s.xp, 18)
  assert.equal(sessionScore(s).bonus, 0, 'без двух третей с первого раза бонуса нет')
  const [after] = finishSession(start(), s, { today: D, seconds: 200, getTask })
  assert.equal(reviewToday(after, D).length, 0)
  assert.equal(reviewToday(after, addDays(D, 1)).length, 6)
})

test('клики наугад не дают дневной цели', () => {
  let total = 0
  let reached = 0
  const rnd = seeded(2027)
  for (let i = 0; i < 2000; i++) {
    const s = play(open(LESSONS[i % 15]), (t, _, __, ss) => {
      const left = t.options.map((_o, k) => k).filter((k) => !ss.tries.includes(k))
      return left[Math.floor(rnd() * left.length)]
    })
    const xp = sessionScore(s).xp
    total += xp
    if (xp >= DAY_GOAL) reached++
  }
  assert.ok(total / 2000 < DAY_GOAL * 0.55, `в среднем ${total / 2000} XP`)
  assert.ok(reached / 2000 < 0.05, `цель наугад: ${reached / 20}%`)
})

test('повтор урока не даёт очков и монет', () => {
  const [a] = finishSession(start(), play(open(), right), { today: D, seconds: 100, getTask })
  const [b, res] = finishSession(a, play(open(lesson, a.best, 'train'), right), { today: D, seconds: 100, getTask })
  assert.deepEqual([b.xp, b.coins, res.xp], [a.xp, a.coins, 0])
})

test('ошибки возвращаются через 1, 3 и 7 дней, потом уходят', () => {
  let r = updateReview({}, { a: 'missed' }, D)
  assert.deepEqual(dueReview(r, addDays(D, 1)), ['a'])
  r = updateReview(r, { a: 'first' }, addDays(D, 1))
  assert.equal(r.a.due, addDays(D, 4))
  r = updateReview(r, { a: 'first' }, addDays(D, 4))
  assert.equal(r.a.due, addDays(D, 11))
  assert.deepEqual(updateReview(r, { a: 'first' }, addDays(D, 11)), {})
  assert.equal(updateReview(r, { a: 'hint' }, addDays(D, 11)).a.step, 0, 'снова ошибся: всё сначала')
})

test('план: один новый урок в день, пропущенные можно догнать', () => {
  const s = start()
  const first = lessonPlan(s, LESSONS, D)
  assert.equal(first.current.id, 'l1')
  assert.deepEqual(first.items.slice(0, 3).map((x) => x.status), ['current', 'locked', 'locked'])
  assert.equal(first.items[1].opens, addDays(D, 1))
  const done = { ...s, lessons: { l1: {} } }
  assert.equal(lessonPlan(done, LESSONS, D).current, null, 'второй урок в тот же день закрыт')
  const later = lessonPlan(done, LESSONS, addDays(D, 3))
  assert.deepEqual([later.current.id, later.behind], ['l2', 3])
  assert.deepEqual(later.items.slice(0, 5).map((x) => x.status), ['done', 'current', 'waiting', 'waiting', 'locked'])
  const all = { ...s, lessons: Object.fromEntries(LESSONS.map((l) => [l.id, {}])) }
  assert.deepEqual([lessonPlan(all, LESSONS, addDays(D, 40)).all, lessonPlan(all, LESSONS, addDays(D, 40)).current], [true, null])
})

test('второй мини-тест открывается на 14-й день, формы у половины в другом порядке', () => {
  const s = start()
  assert.deepEqual([testPlan(s, D).before, testPlan(s, D).after], ['open', 'locked'])
  assert.equal(testPlan(s, addDays(D, 12)).after, 'locked')
  assert.equal(testPlan(s, '2027-01-31').after, 'open')
  assert.deepEqual([formFor({ order: 0 }, 'before'), formFor({ order: 0 }, 'after')], ['A', 'B'])
  assert.deepEqual([formFor({ order: 1 }, 'before'), formFor({ order: 1 }, 'after')], ['B', 'A'])
})

test('мини-тест: баллы, разделы, время и ошибки по 5 в день', () => {
  let e = startExam({ which: 'before', form: 'A', tasks: FORMS.A, rnd: seeded(3), day: D, startedAt: 1 })
  assert.equal(unanswered(e), 30)
  e = tick(e, 60)
  assert.equal(secondsLeft(e), EXAM_MINUTES * 60 - 60)
  FORMS.A.forEach((t, i) => { e = answer(e, t.id, i < 18 ? t.answer : wrong(t, 0)) })
  e = answer(e, 'A-01', wrong(FORMS.A[0], 0))
  e = answer(e, 'A-01', FORMS.A[0].answer) // передумал: считается последний ответ
  e = finishExam(e, getTask, D, 2)
  assert.deepEqual([e.right, e.total, e.status], [18, 30, 'done'])
  assert.deepEqual(e.by, { compare: [6, 6], choice: [6, 6], analogy: [3, 3], completion: [3, 3], reading: [0, 6], grammar: [0, 6] })
  assert.equal(answer(e, 'A-30', 0), e, 'после завершения ответ не меняется')
  const [s, res] = finishTest(start(), e, { today: D })
  assert.deepEqual([s.streak, res.xp, s.tests.before.right], [1, 36, 18])
  assert.deepEqual([1, 2, 3, 4].map((n) => dueReview(s.review, addDays(D, n)).length), [5, 10, 12, 12])
  assert.equal(reviewToday(s, addDays(D, 9)).length, 6, 'в день не больше шести')
  assert.equal(s.outbox[0].form, 'A')
})

test('пустой мини-тест не засчитывает день', () => {
  const e = finishExam(startExam({ which: 'before', form: 'A', tasks: FORMS.A, day: D, startedAt: 1 }), getTask, D)
  assert.equal(finishTest(start(), e, { today: D })[0].streak, 0)
})

test('тренировка берёт задачи только из пройденных уроков, слабые вперёд', () => {
  const s = start({ lessons: { l1: {}, l2: {}, l5: {} }, best: Object.fromEntries(LESSONS[0].tasks.map((t) => [t.id, 2])) })
  const ids = trainIds(s, LESSONS, seeded(5))
  assert.equal(ids.length, 6)
  assert.ok(ids.every((id) => id.startsWith('ana')), 'сначала нерешённые, тексты не берём')
})

test('сундук: один в день и только после цели', () => {
  const s = start({ xpByDay: { [D]: 40 } })
  assert.ok(chestReady(s, D))
  const [a, reward] = openChest(s, D, 0.5)
  assert.equal(a.coins, reward.coins)
  assert.ok(!chestReady(a, D))
  assert.equal(openChest(a, D, 0.5)[1], null)
  assert.ok(openChest(s, D, 0.05)[1].freeze)
  assert.ok(openChest({ ...s, freezes: 3 }, D, 0.05)[1].coins >= 10)
})

test('оценка урока уходит на сервер один раз, последняя', () => {
  let s = start({ lessons: { l1: { day: D } } })
  s = rateLesson(rateLesson(s, 'l1', 0), 'l1', 2)
  assert.deepEqual(s.outbox.filter((e) => e.kind === 'feel').map((e) => e.right), [2])
})

test('достижения не засчитываются заранее', () => {
  assert.equal(achievements(start()).filter((a) => a.done).length, 0)
  const s = start({ tests: { before: { right: 10 }, after: { right: 14 } }, longest: 7, activeDays: [D] })
  assert.deepEqual(achievements(s).filter((a) => a.done).map((a) => a.id), ['first', 'three', 'week', 'gain'])
})

const ev = (kind, ref, day, r, total, extra = {}) => ({ kind, ref, day, right: r, total, seconds: 300, by: {}, missed: [], ...extra })
const member = (name, days, events) => ({ id: name, name, group: 'A', joined: D, active_days: days, events })
test('отчёт: прирост только у сдавших оба теста, кто молчит, где ошибки', () => {
  const today = addDays(D, 13)
  const r = groupReport([
    member('Айбек', [D, today], [ev('test', 'before', D, 12, 30, { by: { grammar: [2, 6] }, missed: ['A-01'] }), ev('test', 'after', today, 18, 30, { by: { grammar: [4, 6] } }), ev('lesson', 'l1', D, 5, 6, { missed: ['cmp-1'] })]),
    member('Бермет', [D, addDays(D, 12)], [ev('test', 'before', D, 15, 30, { missed: ['A-01'] }), ev('test', 'after', today, 17, 30)]),
    member('Чолпон', [D], [ev('test', 'before', D, 20, 30), ev('lesson', 'l1', D, 1, 6, { seconds: 15 })]),
    member('Данияр', [], []),
  ], today)
  assert.deepEqual([r.total, r.day, r.today, r.alive, r.before, r.after, r.gain, r.gainFrom], [4, 14, 1, 2, 3, 2, 4, 2])
  assert.deepEqual(r.topics.map((t) => [t.kind, t.ok, t.all]), [['grammar', 6, 12]])
  assert.deepEqual(r.hardest, [{ id: 'A-01', n: 2 }])
  const by = Object.fromEntries(r.rows.map((x) => [x.name, x]))
  assert.deepEqual([by['Айбек'].gain, by['Чолпон'].gain, by['Данияр'].silent], [6, null, 13])
  assert.ok(by['Чолпон'].random, 'две с половиной секунды на задачу')
  assert.ok(!by['Айбек'].random)
  assert.match(reportText(r, today), /Средний прирост: \+4 \(сдали оба теста: 2\)/)
  assert.match(reminderText(r, 'https://x'), /Бермет, Чолпон, Данияр/)
})
test('пустая группа не ломает отчёт', () => {
  const r = groupReport([], D)
  assert.deepEqual([r.total, r.gain, r.avgBefore, r.hardest.length], [0, null, null, 0])
  assert.match(reportText(r, D), /–/)
})
test('CSV: имя-формула и точка с запятой безвредны', () => {
  const csv = reportCsv(groupReport([member('=HYPERLINK("x")', [D], []), member('A;B', [D], [])], D))
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/)
  assert.match(csv, /"A;B"/)
  assert.ok(csv.startsWith('\ufeff'))
})
test('все задачи можно решить и ошибочно, и верно', () => {
  for (const l of LESSONS) assert.equal(sessionScore(play(open(l), right)).right, 6)
  for (const t of TASKS) assert.ok(t.answer < t.options.length)
})
