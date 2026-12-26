// Огонёк: серия дней подряд. День засчитан, если решено хотя бы DAY_TASKS задач.
import { addDays, diffDays } from './days.js'

export const DAY_TASKS = 5
export const FREEZE_PRICE = 50
export const REPAIR_PRICE = 100
export const MAX_FREEZES = 3

/** Уровни огонька: цвет меняется с длиной серии. */
export function tier(n) {
  if (n >= 100) return { id: 'legend', name: 'Легенда', from: 100, next: null }
  if (n >= 30) return { id: 'blaze', name: 'Пламя', from: 30, next: 100 }
  if (n >= 3) return { id: 'fire', name: 'Огонь', from: 3, next: 30 }
  if (n >= 1) return { id: 'spark', name: 'Искра', from: 1, next: 3 }
  return { id: 'off', name: 'Не зажжён', from: 0, next: 1 }
}

/**
 * Догоняет пропущенные дни. Заморозки тратятся, только если их хватает на весь пропуск:
 * сжечь заморозку и всё равно потерять серию было бы обидно.
 */
export function settle(s, today) {
  if (!s.lastActive || s.streak === 0) return s
  const missed = diffDays(s.lastActive, today) - 1
  if (missed <= 0) return s
  if (s.freezes >= missed) {
    const frozen = Array.from({ length: missed }, (_, i) => addDays(s.lastActive, i + 1))
    return { ...s, freezes: s.freezes - missed, frozenDays: [...s.frozenDays, ...frozen], lastActive: addDays(today, -1) }
  }
  return { ...s, streak: 0, lostStreak: s.streak, lostDay: today }
}

/** Засчитывает сегодняшний день. Возвращает [состояние, продлилась ли серия]. */
export function markActive(state, today) {
  if (state.activeDays.includes(today)) return [state, false]
  const s = settle(state, today)
  const goesOn = s.streak > 0 && s.lastActive && diffDays(s.lastActive, today) === 1
  const streak = goesOn ? s.streak + 1 : 1
  return [{
    ...s,
    activeDays: [...s.activeDays, today],
    streak,
    longest: Math.max(s.longest, streak),
    lastActive: today,
    lostStreak: 0,
    lostDay: null,
  }, true]
}

/** Погасшую серию можно вернуть за монеты в тот же день, когда она погасла. */
export const canRepair = (s, today) => s.streak === 0 && s.lostStreak > 0 && s.lostDay === today
export function repair(s, today) {
  if (!canRepair(s, today) || s.coins < REPAIR_PRICE) return s
  return { ...s, coins: s.coins - REPAIR_PRICE, streak: s.lostStreak, lastActive: addDays(today, -1), lostStreak: 0, lostDay: null }
}
export function buyFreeze(s) {
  if (s.coins < FREEZE_PRICE || s.freezes >= MAX_FREEZES) return s
  return { ...s, coins: s.coins - FREEZE_PRICE, freezes: s.freezes + 1 }
}

/** Общий огонёк с другом: сколько дней подряд занимались оба. */
export function sharedStreak(mine, theirs, today) {
  const set = new Set(theirs)
  const both = new Set(mine.filter((d) => set.has(d)))
  const today2 = both.has(today)
  let d = today2 ? today : addDays(today, -1)
  let n = 0
  while (both.has(d)) { n++; d = addDays(d, -1) }
  return { streak: n, today: today2 }
}

/** Серия друга по его дням: сервер хранит число на момент его последнего входа, поэтому проверяем, не погасла ли она. */
export const liveStreak = (p, today) =>
  p.active_days?.includes(today) || p.active_days?.includes(addDays(today, -1)) ? p.streak : 0

export const xpOn = (byDay, day) => byDay?.[day] ?? 0
export const xpWeek = (byDay, today) =>
  Object.entries(byDay ?? {}).reduce((sum, [d, v]) => (d > addDays(today, -7) && d <= today ? sum + v : sum), 0)
