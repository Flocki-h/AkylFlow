// Мини-тест: 30 вопросов без подсказок, время как на ОРТ. Время идёт, только пока тест открыт на экране.
import { optionOrder } from './session.js'

export const EXAM_MINUTES = 43 // 6 + 12 + 6 + 12 + 7: темп настоящего ОРТ, в пять раз короче

export function startExam({ which, form, tasks, rnd = Math.random, day, startedAt = Date.now() }) {
  return {
    which, form, day, startedAt, status: 'running',
    ids: tasks.map((t) => t.id),
    orders: Object.fromEntries(tasks.map((t) => [t.id, optionOrder(t, rnd)])),
    answers: {}, at: 0, seconds: 0,
  }
}
export const answer = (e, id, option) => (e.status === 'running' ? { ...e, answers: { ...e.answers, [id]: option } } : e)
export const goTo = (e, at) => ({ ...e, at: Math.max(0, Math.min(e.ids.length - 1, at)) })
export const tick = (e, seconds) => (e.status === 'running' ? { ...e, seconds: e.seconds + seconds } : e)
export const secondsLeft = (e) => EXAM_MINUTES * 60 - e.seconds
export const unanswered = (e) => e.ids.filter((id) => e.answers[id] === undefined).length

export function finishExam(e, getTask, day, finishedAt = Date.now()) {
  if (e.status === 'done') return e
  const by = {}
  const missed = []
  let right = 0
  for (const id of e.ids) {
    const t = getTask(id)
    const ok = e.answers[id] === t.answer
    by[t.kind] ??= [0, 0]
    by[t.kind][1]++
    if (ok) { right++; by[t.kind][0]++ } else missed.push(id)
  }
  return { ...e, status: 'done', right, total: e.ids.length, by, missed, finishedAt, finishedDay: day }
}
