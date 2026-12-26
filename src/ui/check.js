// Проверка задач для тех, кто сам сдал ОРТ: сначала решаешь вслепую, потом сверяешь с ключом и ставишь оценку.
// Адреса: #check все задачи, #check=1-100 номера, #check=cmp-3,B-12 только эти.
import { html, useEffect, useMemo, useState } from '../../vendor/preact-htm.js'
import { getLesson, KINDS, TASKS } from '../content/index.js'
import { plural } from '../logic/days.js'
import { Rich } from '../text.js'
import { copyText, Icon, Sheet } from './kit.js'
import { Options, Passage, Question } from './task.js'

const KEY = 'akylflow.check'
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {} } catch { return {} } }
const VERDICTS = { ok: 'Всё верно', bad: 'Есть ошибка', hmm: 'Спорно' }

export function parseRange(text) {
  if (!text) return TASKS
  const parts = text.split(',').map((x) => x.trim()).filter(Boolean)
  return TASKS.filter((t) => parts.some((p) => {
    const m = p.match(/^(\d+)-(\d+)$/)
    return m ? t.n >= Number(m[1]) && t.n <= Number(m[2]) : p === t.id || p === String(t.n)
  }))
}
export function checkReport(list, marks, who) {
  const seen = list.filter((t) => marks[t.id]?.verdict)
  const rows = seen.filter((t) => marks[t.id].verdict !== 'ok' || marks[t.id].pick !== t.answer)
  return [
    `Проверка задач AkylFlow${who ? `, ${who}` : ''}: ${seen.length} из ${list.length}`,
    `Без замечаний: ${seen.length - rows.length}`,
    ...rows.map((t) => {
      const m = marks[t.id]
      return `${t.id} (№ ${t.n}): ${VERDICTS[m.verdict].toLowerCase()}${m.pick !== t.answer ? `, мой ответ: ${t.options[m.pick]}` : ''}${m.note ? `. ${m.note}` : ''}`
    }),
    rows.length ? `Спорные ссылкой: ${location.origin}${location.pathname}#check=${rows.map((t) => t.id).join(',')}` : '',
  ].filter(Boolean).join('\n')
}

export function Check({ range, onClose }) {
  const list = useMemo(() => parseRange(range), [range])
  const [marks, setMarks] = useState(load)
  const [at, setAt] = useState(() => Math.max(0, list.findIndex((t) => !load()[t.id]?.verdict)))
  const [who, setWho] = useState(() => load().who ?? '')
  const [done, setDone] = useState(false)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ ...marks, who })) } catch { /* приватный режим */ } }, [marks, who])
  if (!list.length) return html`<div class="full"><main class="full-body"><h1>Таких задач нет</h1><button class="btn" onClick=${onClose}>На главную</button></main></div>`
  const t = list[at]
  const m = marks[t.id] ?? {}
  const set = (x) => setMarks((all) => ({ ...all, [t.id]: { ...all[t.id], ...x } }))
  const picked = m.pick !== undefined
  const seen = list.filter((x) => marks[x.id]?.verdict).length
  const go = (i) => { setAt(Math.max(0, Math.min(list.length - 1, i))); scrollTo(0, 0) }
  const where = /^[AB]-/.test(t.id) ? `мини-тест, форма ${t.id[0] === 'A' ? 'А' : 'Б'}` : `урок «${getLesson(`l${Math.ceil(t.n / 6)}`).title}»`
  return html`<div class="full" key=${t.id}>
    <div class="full-top"><button class="icon-btn" onClick=${onClose} aria-label="Закрыть проверку"><${Icon} name="close" /></button>
      <b>Задача ${t.n}</b><span class="muted">${t.id}</span><span class="grow" /><button class="map-btn" onClick=${() => setDone(true)}>${seen} из ${list.length}</button></div>
    <main class="full-body task">
      <p class="muted">${KINDS[t.kind].name}, ${where}</p>
      ${t.passage && html`<${Passage} id=${t.passage} />`}
      <${Question} task=${t} />
      <${Options} task=${t} order=${t.options.map((_, i) => i).sort((a, b) => (t.kind === 'compare' ? a - b : t.options[a].localeCompare(t.options[b], 'ru')))} tries=${picked ? [m.pick] : []} reveal=${picked} locked=${picked} onPick=${(i) => set({ pick: i })} />
      ${!picked && html`<p class="muted">Сначала реши сам. Ключ и разбор появятся после ответа.</p>`}
      ${picked && html`<div class=${`hint${m.pick === t.answer ? ' fine' : ''}`}>
        <b>${m.pick === t.answer ? 'Совпало с ключом' : 'Не совпало с ключом'}</b>
        <p><b>Подсказка:</b> <${Rich}>${t.hint}<//></p><p><b>Разбор:</b> <${Rich}>${t.why}<//></p></div>
      <p><b>Условие, ответ и разбор в порядке?</b></p>
      <div class="seg">${Object.entries(VERDICTS).map(([k, text]) => html`<button class=${m.verdict === k ? 'on' : ''} aria-pressed=${m.verdict === k} onClick=${() => { set({ verdict: k }); if (k === 'ok' && at < list.length - 1) setTimeout(() => go(at + 1), 180) }}>${text}</button>`)}</div>
      ${m.verdict && m.verdict !== 'ok' && html`<textarea class="input" rows="3" value=${m.note ?? ''} placeholder="Что не так и как исправить" aria-label="Что не так и как исправить" onInput=${(e) => set({ note: e.target.value })} />`}`}
    </main>
    <footer class="full-foot row">
      <button class="btn quiet" disabled=${at === 0} onClick=${() => go(at - 1)} aria-label="Предыдущая"><${Icon} name="back" /></button>
      ${at === list.length - 1 ? html`<button class="btn grow" onClick=${() => setDone(true)}>Итог</button>` : html`<button class=${`btn grow${m.verdict ? '' : ' quiet'}`} onClick=${() => go(at + 1)}>${m.verdict ? 'Дальше' : 'Пропустить'}</button>`}
    </footer>
    ${done && html`<${Sheet} title="Итог проверки" onClose=${() => setDone(false)}>
      <p>Проверено ${seen} ${plural(seen, 'задача', 'задачи', 'задач')} из ${list.length}.</p>
      <label for="who">Кто проверял</label><input id="who" class="input" value=${who} maxlength="24" onInput=${(e) => setWho(e.target.value)} />
      <button class="btn wide" disabled=${!seen} onClick=${() => copyText(checkReport(list, marks, who), 'Итог скопирован, отправь его в чат')}><${Icon} name="copy" size=${19} />Скопировать итог</button>
      ${list.length === TASKS.length && html`<p class="muted small">Поделить работу можно ссылками: #check=1-100 и #check=101-150 в конце адреса сайта.</p>`}<//>`}
  </div>`
}
