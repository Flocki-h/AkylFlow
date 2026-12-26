import { FORMS } from './forms.js'
import { LESSONS } from './lessons.js'
import { PASSAGES } from './passages.js'

export { FORMS, LESSONS, PASSAGES }
export { COMPARE, KINDS } from './make.js'

/** Все 150 задач. Номер задачи для проверки: место в этом списке. */
export const TASKS = [...LESSONS.flatMap((l) => l.tasks), ...FORMS.A, ...FORMS.B].map((t, i) => ({ ...t, n: i + 1 }))
const byId = new Map(TASKS.map((t) => [t.id, t]))
export const getTask = (id) => byId.get(id)
export const getLesson = (id) => LESSONS.find((l) => l.id === id)
