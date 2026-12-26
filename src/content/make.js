// Помощники для записи задач. Во всех задачах, кроме сравнения, верный ответ записан ПЕРВЫМ:
// на экране ответы перемешиваются. Разметка: [[3/7]] дробь, x^{2} степень, log_{2} индекс, √{50} корень.

export const KINDS = {
  compare: { name: 'Сравнение величин', short: 'Сравнение' },
  choice: { name: 'Математика', short: 'Математика' },
  analogy: { name: 'Аналогии', short: 'Аналогии' },
  completion: { name: 'Дополнение предложений', short: 'Дополнение' },
  reading: { name: 'Чтение и понимание', short: 'Чтение' },
  grammar: { name: 'Практическая грамматика', short: 'Грамматика' },
}
export const COMPARE = ['А больше', 'Б больше', 'равны', 'нельзя определить']
const SIGN = { A: 0, B: 1, '=': 2, '?': 3 }

/** Сравнение: [условие или null, колонка А, колонка Б, 'A' | 'B' | '=' | '?', подсказка, разбор] */
export const cmp = (id, [given, a, b, sign, hint, why]) =>
  ({ id, kind: 'compare', q: 'Сравни величины в колонках.', given, a, b, options: COMPARE, answer: SIGN[sign], hint, why })

/** Обычный вопрос: [вопрос, [верный, остальные…], подсказка, разбор] */
export const ask = (kind) => (id, [q, options, hint, why, passage]) =>
  ({ id, kind, q, options, answer: 0, hint, why, ...(passage ? { passage } : {}) })

export const mat = ask('choice')
export const ana = ask('analogy')
export const com = ask('completion')
export const gra = ask('grammar')
export const rea = (passage) => (id, row) => ask('reading')(id, [...row, passage])

/** many(cmp, 'cmp', 1, [...]) → задачи cmp-1, cmp-2, … */
export const many = (make, prefix, from, rows) => rows.map((row, i) => make(`${prefix}-${from + i}`, row))
