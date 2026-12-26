// Проверка 150 задач: состав, оформление и все ответы по математике, пересчитанные отдельно от разборов.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COMPARE, FORMS, KINDS, LESSONS, PASSAGES, TASKS, getTask } from '../src/content/index.js'

const count = (list) => list.reduce((acc, t) => ({ ...acc, [t.kind]: (acc[t.kind] ?? 0) + 1 }), {})

test('150 задач в пропорциях основного теста ОРТ', () => {
  assert.equal(TASKS.length, 150)
  assert.equal(new Set(TASKS.map((t) => t.id)).size, 150)
  assert.deepEqual(count(TASKS), { compare: 30, analogy: 15, grammar: 30, choice: 30, reading: 30, completion: 15 })
  assert.equal(LESSONS.length, 15)
  for (const l of LESSONS) {
    assert.equal(l.tasks.length, 6, l.id)
    assert.ok(l.title && l.trick.text && l.trick.example && l.trick.steps.length >= 2, l.id)
  }
})

test('две формы мини-теста устроены одинаково', () => {
  for (const f of [FORMS.A, FORMS.B]) {
    assert.equal(f.length, 30)
    assert.deepEqual(count(f), { compare: 6, choice: 6, analogy: 3, completion: 3, reading: 6, grammar: 6 })
  }
  FORMS.A.forEach((t, i) => assert.equal(t.kind, FORMS.B[i].kind))
})

test('каждая задача оформлена правильно', () => {
  for (const t of TASKS) {
    assert.ok(KINDS[t.kind], t.id)
    assert.ok(t.q && t.hint?.length > 5 && t.why?.length > 10, `${t.id}: нет текста`)
    assert.equal(new Set(t.options).size, t.options.length, `${t.id}: одинаковые варианты`)
    assert.equal(t.options.length, t.kind === 'choice' ? 5 : 4, t.id)
    if (t.kind === 'compare') { assert.equal(t.options, COMPARE); assert.ok(t.a && t.b, t.id) } else assert.equal(t.answer, 0, t.id)
    if (t.kind === 'reading') assert.ok(PASSAGES[t.passage], t.id)
    // Ответы перемешиваются, поэтому буквы вариантов в разборе запрещены (колонки А и Б в сравнении можно).
    if (t.kind !== 'compare') assert.doesNotMatch(t.why + t.hint, /вариант[а-я]* «?[АБВГД][»\s.,]|ответ «?[АБВГД][»\s.,]/, t.id)
    for (const s of [t.q, t.a, t.b, t.given, t.hint, t.why, ...t.options].filter(Boolean)) {
      assert.equal((s.match(/\[\[/g) ?? []).length, (s.match(/\]\]/g) ?? []).length, `${t.id}: скобки дроби`)
      assert.equal((s.match(/\{/g) ?? []).length, (s.match(/\}/g) ?? []).length, `${t.id}: фигурные скобки`)
      assert.doesNotMatch(s, /\s{3,}|\.\.\.| ,|undefined/, `${t.id}: ${s}`)
    }
  }
})

test('верный ответ не выдаёт себя длиной', () => {
  for (const kind of ['reading', 'completion', 'analogy', 'grammar']) {
    const list = TASKS.filter((t) => t.kind === kind)
    const longest = list.filter((t) => t.options.slice(1).every((o) => o.length < t.options[0].length)).length
    assert.ok(longest / list.length <= 0.4, `${kind}: верный ответ самый длинный в ${longest} из ${list.length}`)
  }
})

test('подсказка не называет верный ответ целиком', () => {
  for (const t of TASKS) {
    if (t.kind === 'compare') continue
    const right = t.options[0].toLowerCase()
    if (right.length > 3) assert.ok(!t.hint.toLowerCase().includes(right), `${t.id}: ответ виден в подсказке`)
  }
})

/* ---------- математика: каждый ответ считаем заново ---------- */
const near = (a, b) => Math.abs(a - b) < 1e-9
const relation = (a, b) => (near(a, b) ? '=' : a > b ? 'A' : 'B')
/** Сравнение с переменной: перебираем разрешённые значения и смотрим, всегда ли исход один. */
const over = (values, a, b) => {
  const seen = new Set(values.map((v) => relation(a(v), b(v))))
  return seen.size === 1 ? [...seen][0] : '?'
}
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 1e-9) + 1 }, (_, i) => from + i * step)
const { sqrt, PI, log2 } = Math

const COMPARE_CHECK = {
  'cmp-1': () => over(range(1, 27, 1), (m) => m, (m) => 28 - m),
  'cmp-2': () => relation(3 / 7, 4 / 9),
  'cmp-3': () => relation(0.35 * 80, 0.8 * 35),
  'cmp-4': () => relation(sqrt(50), 7),
  'cmp-5': () => relation(0.3 ** 2, 0.3),
  'cmp-6': () => relation(100 ** 2, 99 * 101),
  'cmp-7': () => over(range(0.1, 5, 0.1), (x) => x, (x) => x * x),
  'cmp-8': () => over(range(-9, -0.1, 0.1), (a) => a ** 2, (a) => a ** 3),
  'cmp-9': () => { const x = (10 + 4) / 2; return relation(x, 2 * (10 - x)) },
  'cmp-10': () => over(range(-50, 50, 1), (n) => Math.abs(n * (n + 1)) % 2, () => 0),
  'cmp-11': () => over(range(0.01, 0.99, 0.01), (a) => a, (a) => 1 / a),
  'cmp-12': () => over([-4, 4], (x) => x, () => 3),
  'cmp-13': () => relation(6 * 6, 4 * 9),
  'cmp-14': () => relation(4 * sqrt(36), 2 * (4 + 9)),
  'cmp-15': () => relation(Math.sin((180 - 50 - 60) * PI / 180), Math.sin(50 * PI / 180)), // стороны относятся как синусы углов
  'cmp-16': () => relation(PI * 9, 2 * PI * 4),
  'cmp-17': () => over(range(0, 10, 0.5), (am) => am, (am) => 10 - am),
  'cmp-18': () => relation(sqrt(5 ** 2 + 12 ** 2), 13),
  'A-01': () => relation(5 / 8, 0.6),
  'A-02': () => relation(0.15 * 60, 0.6 * 15),
  'A-03': () => over(range(1.1, 9, 0.1), (x) => x * x, (x) => x),
  'A-04': () => over([-5, 5], (x) => x, () => 4),
  'A-05': () => relation(4 * 8, 2 * (4 + 16)),
  'A-06': () => relation(12 * 3 - 10 - 11, 15),
  'B-01': () => relation(0.7, 5 / 7),
  'B-02': () => relation(0.24 * 50, 0.5 * 24),
  'B-03': () => over(range(0.05, 0.95, 0.05), (x) => x * x, (x) => x),
  'B-04': () => over([-6, 6], (x) => x, () => 5),
  'B-05': () => relation(2 * (3 + 12), 4 * 6),
  'B-06': () => relation(9 * 4 - 7 - 8 - 10, 12),
}
test('30 сравнений: ответ пересчитан', () => {
  const list = TASKS.filter((t) => t.kind === 'compare')
  assert.deepEqual(Object.keys(COMPARE_CHECK).sort(), list.map((t) => t.id).sort())
  for (const t of list) assert.equal('AB=?'[t.answer], COMPARE_CHECK[t.id](), t.id)
})

const integers = range(-100, 100, 1)
const CHOICE_CHECK = {
  'mat-1': () => 4000 * 0.85,
  'mat-2': () => (100 - 80) / 80 * 100,
  'mat-3': () => 240 / 1.2,
  'mat-4': () => (100 * 1.1 * 0.9 < 100 ? `уменьшилась на ${Math.round(100 - 100 * 1.1 * 0.9)}%` : 'нет'),
  'mat-5': () => 6 * 10 / 4,
  'mat-6': () => 300 * 0.12 / 0.09 - 300,
  'mat-7': () => 2 * ((11 + 7) / 3) + 1,
  'mat-8': () => (57 ** 2 - 43 ** 2) / (57 - 43),
  'mat-9': () => 2 ** (log2(32) - 2),
  'mat-10': () => integers.filter((x) => -3 < 2 * x + 1 && 2 * x + 1 <= 7).length,
  'mat-11': () => { const d = sqrt(81 - 4 * 14); const x = (9 + d) / 2; const y = (9 - d) / 2; return x * x + y * y },
  'mat-12': () => log2(40) - log2(5),
  'mat-13': () => 270 / (60 + 75),
  'mat-14': () => 1 / (1 / 6 + 1 / 3),
  'mat-15': () => 11 * 72 - 10 * 70,
  'mat-16': () => {
    let n = 0
    for (let a = 1; a <= 4; a++) for (let b = 1; b <= 4; b++) for (let c = 1; c <= 4; c++) if (a !== b && b !== c && a !== c) n++
    return n
  },
  'mat-17': () => 2 / (1 / 40 + 1 / 60),
  'mat-18': () => {
    let both = 0
    let all = 0
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) if (i !== j) { all++; if (i < 4 && j < 4) both++ }
    return both / all
  },
  'A-07': () => 12000 * 1.05,
  'A-08': () => 3 * ((28 - 3) / 5) - 4,
  'A-09': () => 180 / (2 + 15 / 60),
  'A-10': () => 640 / 0.8,
  'A-11': () => 6 * sqrt(10 ** 2 - 6 ** 2) / 2,
  'A-12': () => 1 / (1 / 4 + 1 / 12),
  'B-07': () => 15000 * 0.92,
  'B-08': () => 5 * ((15 + 9) / 4) + 2,
  'B-09': () => 126 / (1 + 45 / 60),
  'B-10': () => 750 / 1.25,
  'B-11': () => 5 * sqrt(13 ** 2 - 5 ** 2) / 2,
  'B-12': () => 1 / (1 / 6 + 1 / 12),
}
/** '13 800 сомов' → 13800, '[[2/15]]' → 0.1333, 'за 1,5 ч' → 1.5 */
const value = (text) => {
  const frac = text.match(/^\[\[(\d+)\/(\d+)\]\]$/)
  if (frac) return frac[1] / frac[2]
  const m = text.replace(/(\d) (?=\d{3})/g, '$1').match(/-?\d+(,\d+)?/)
  return Number(m[0].replace(',', '.'))
}
test('30 задач по математике: верен первый вариант и только он', () => {
  const list = TASKS.filter((t) => t.kind === 'choice')
  assert.deepEqual(Object.keys(CHOICE_CHECK).sort(), list.map((t) => t.id).sort())
  for (const t of list) {
    const want = CHOICE_CHECK[t.id]()
    if (typeof want === 'string') { assert.equal(t.options[0], want, t.id); continue }
    assert.ok(near(value(t.options[0]), want), `${t.id}: ${t.options[0]} вместо ${want}`)
    for (const o of t.options.slice(1)) {
      if (/log/.test(o)) assert.ok(!near(log2(35), want))
      else assert.ok(!near(value(o), want), `${t.id}: два верных ответа`)
    }
  }
})

test('в разборах верная арифметика', () => {
  // Ищем в разборах равенства вида «6 · 10 = 60» и проверяем каждое.
  let checked = 0
  for (const t of TASKS) {
    const text = [t.why, t.hint].join(' ').replace(/(\d) (?=\d{3}(?!\d))/g, '$1')
    for (const m of text.matchAll(/(?<![\d,=·:+−^{(\/a-zа-яπ√])\s?((?:\d+(?:,\d+)?|\[\[\d+\/\d+\]\])(?: [·:+−] (?:\d+(?:,\d+)?|\[\[\d+\/\d+\]\]))+) = (\d+(?:,\d+)?|\[\[\d+\/\d+\]\])(?![\d^{·:])/g)) {
      const toJs = (s) => s.replace(/\[\[(\d+)\/(\d+)\]\]/g, '($1/$2)').replace(/,/g, '.').replace(/·/g, '*').replace(/:/g, '/').replace(/−/g, '-')
      const left = Function(`return ${toJs(m[1])}`)()
      const right = Function(`return ${toJs(m[2])}`)()
      assert.ok(Math.abs(left - right) < 1e-6, `${t.id}: ${m[0]}`)
      checked++
    }
  }
  assert.ok(checked >= 45, `проверено равенств: ${checked}`)
})

test('getTask находит задачу по id', () => {
  assert.equal(getTask('A-07').n, 97)
  assert.equal(getTask('нет'), undefined)
})
