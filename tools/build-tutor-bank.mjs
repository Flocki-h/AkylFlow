// Собирает банк задач для ИИ-тьютора из src/content. Запускать после каждой правки задач: npm run bank
import { readFileSync, writeFileSync } from 'node:fs'
import { KINDS, PASSAGES, TASKS } from '../src/content/index.js'
import { plainText as p } from '../src/text.js'

export function buildBank() {
  const tasks = Object.fromEntries(TASKS.map((t) => [t.id, {
    section: KINDS[t.kind].name,
    question: p(t.kind === 'compare' ? `${t.given ? `Дано: ${t.given}. ` : ''}Колонка А: ${t.a}. Колонка Б: ${t.b}. Что больше?` : t.q),
    options: t.options.map(p),
    answer: t.answer,
    hint: p(t.hint),
    why: p(t.why),
    ...(t.passage ? { passage: t.passage } : {}),
  }]))
  const passages = Object.fromEntries(Object.entries(PASSAGES).map(([id, x]) => [id, x.parts.map((q) => [q.name, ...q.text].filter(Boolean).join('\n')).join('\n\n')]))
  return JSON.stringify({ tasks, passages }, null, 1) + '\n'
}
/** Та же функция одним файлом: её удобно вставить в редактор на сайте Supabase. */
export function buildOneFile() {
  const code = readFileSync(new URL('../supabase/functions/tutor/index.ts', import.meta.url), 'utf8')
  const line = "import bank from './bank.json' with { type: 'json' }"
  if (!code.includes(line)) throw new Error('в index.ts изменилась строка с банком задач')
  return '// Собрано командой npm run bank из supabase/functions/tutor. Правь там, а не здесь.\n' + code.replace(line, () => `const bank = ${JSON.stringify(JSON.parse(buildBank()))}`)
}
if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(new URL('../supabase/functions/tutor/bank.json', import.meta.url), buildBank())
  writeFileSync(new URL('../supabase/tutor-one-file.ts', import.meta.url), buildOneFile())
  console.log('bank.json и tutor-one-file.ts обновлены')
}
