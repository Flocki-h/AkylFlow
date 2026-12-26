// Движок урока. Чистые функции: на входе занятие и действие, на выходе новое занятие.
//
// Правила честных очков:
//   верно с первого раза            10 XP
//   верно после подсказки            3 XP
//   не угадал дважды                 0 XP, показываем разбор, задача вернётся в конце занятия
//   задача, которую уже решал сам    0 XP (повтором урока очки не набрать)
import { addDays } from './days.js'

export const XP_FIRST = 10
export const XP_HINT = 3
export const XP_REVIEW = 5
export const PASS_BONUS = 10
export const COINS_LESSON = 10
export const COINS_CLEAN = 5
const REVIEW_STEPS = [1, 3, 7] // через сколько дней возвращается ошибка

export function shuffled(list, rnd = Math.random) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
/** Порядок ответов. В сравнении величин он всегда один и тот же, как на экзамене. */
export const optionOrder = (task, rnd = Math.random) => {
  const idx = task.options.map((_, i) => i)
  return task.kind === 'compare' ? idx : shuffled(idx, rnd)
}

/** mode: lesson | review | train */
export function startSession({ mode, ref, tasks, best = {}, rnd = Math.random, startedAt = Date.now() }) {
  return {
    mode, ref, startedAt,
    queue: tasks.map((t) => ({ id: t.id, order: optionOrder(t, rnd), again: false })),
    total: tasks.length,
    at: 0,
    tries: [],          // какие ответы уже нажаты в текущей задаче (номера из task.options)
    state: 'ask',       // ask | hint | right | shown
    results: {},        // id → first | hint | missed
    best,
    xp: 0,
    gain: 0,
    combo: 0,
    bestCombo: 0,
    seconds: 0,
    done: false,
  }
}

const firstTimeXp = (s, id, value) => {
  if ((s.best[id] ?? 0) >= 2) return 0
  return s.mode === 'lesson' ? value : value === XP_FIRST ? XP_REVIEW : 0
}

export function pick(s, task, option) {
  if (s.done || s.state === 'right' || s.state === 'shown' || s.tries.includes(option)) return s
  const item = s.queue[s.at]
  const right = option === task.answer
  const tries = [...s.tries, option]
  const first = s.tries.length === 0
  if (right) {
    const gain = item.again ? 0 : firstTimeXp(s, item.id, first ? XP_FIRST : XP_HINT)
    const combo = first && !item.again ? s.combo + 1 : 0
    return {
      ...s, tries, state: 'right', gain, xp: s.xp + gain, combo, bestCombo: Math.max(s.bestCombo, combo),
      results: item.again ? s.results : { ...s.results, [item.id]: first ? 'first' : 'hint' },
    }
  }
  // Вторая ошибка (или любая ошибка на повторе): показываем ответ с разбором.
  if (!first || item.again) {
    return { ...s, tries, state: 'shown', gain: 0, combo: 0, results: item.again ? s.results : { ...s.results, [item.id]: 'missed' } }
  }
  return { ...s, tries, state: 'hint', gain: 0, combo: 0 }
}

export function next(s, getTask, rnd = Math.random) {
  if (s.state !== 'right' && s.state !== 'shown') return s
  const item = s.queue[s.at]
  const queue = s.state === 'shown'
    ? [...s.queue, { id: item.id, order: optionOrder(getTask(item.id), rnd), again: true }]
    : s.queue
  const at = s.at + 1
  return { ...s, queue, at, tries: [], state: 'ask', gain: 0, done: at >= queue.length }
}

export function sessionScore(s) {
  const all = Object.entries(s.results)
  const right = all.filter(([, r]) => r === 'first').length
  const missed = all.filter(([, r]) => r !== 'first').map(([id]) => id)
  const clean = right === s.total
  const passed = right * 3 >= s.total * 2 // две трети с первого раза
  const bonus = s.mode === 'lesson' && passed ? PASS_BONUS : 0
  return { right, total: s.total, missed, clean, passed, bonus, xp: s.xp + bonus }
}

/** Ошибки возвращаются через 1, 3 и 7 дней, пока не решишь все три раза сам. */
export function updateReview(review, results, today) {
  const out = { ...review }
  for (const [id, r] of Object.entries(results)) {
    if (r !== 'first') out[id] = { due: addDays(today, REVIEW_STEPS[0]), step: 0 }
    else if (out[id]) {
      const step = out[id].step + 1
      if (step >= REVIEW_STEPS.length) delete out[id]
      else out[id] = { due: addDays(today, REVIEW_STEPS[step]), step }
    }
  }
  return out
}
export const dueReview = (review, today) =>
  Object.entries(review).filter(([, r]) => r.due <= today).sort((a, b) => (a[1].due < b[1].due ? -1 : 1)).map(([id]) => id)

const RANK = { missed: 0, hint: 1, first: 2 }
export function updateBest(best, results) {
  const out = { ...best }
  for (const [id, r] of Object.entries(results)) out[id] = Math.max(out[id] ?? 0, RANK[r])
  return out
}
