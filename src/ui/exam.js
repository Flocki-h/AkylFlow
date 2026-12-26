// Мини-тест: 30 вопросов без подсказок. Можно выйти и вернуться, время стоит, пока тест закрыт.
import { html, useEffect, useRef, useState } from '../../vendor/preact-htm.js'
import { FORMS, KINDS, getTask } from '../content/index.js'
import { clock, plural } from '../logic/days.js'
import { answer, EXAM_MINUTES, goTo, secondsLeft, startExam, tick, unanswered } from '../logic/exam.js'
import { signed } from '../logic/report.js'
import { getState, update } from '../store.js'
import { Rich } from '../text.js'
import { Icon, Sheet, shareText, sound, useBack } from './kit.js'
import { Options, Passage, Question } from './task.js'

export const EXAM_NAME = { before: 'Мини-тест до', after: 'Мини-тест после' }

export function ExamIntro({ which, form, today, onStart, onClose }) {
  const start = () => {
    update((s) => ({ ...s, tests: { ...s.tests, [which]: startExam({ which, form, tasks: FORMS[form], day: today }) } }))
    onStart()
  }
  return html`<${Sheet} title=${which === 'before' ? 'Мини-тест: точка старта' : 'Мини-тест: что изменилось'} onClose=${onClose}>
    <p>${which === 'before'
      ? 'Он покажет, откуда ты начинаешь. Через две недели будет второй такой же, и ты увидишь свой рост в баллах, а не на ощущениях.'
      : 'Вопросы новые, сложность та же. Сравним с первым тестом.'}</p>
    <ul class="facts">
      <li>30 вопросов: в пять раз короче основного теста, пропорции те же</li>
      <li>${EXAM_MINUTES} ${plural(EXAM_MINUTES, 'минута', 'минуты', 'минут')}, темп как на настоящем ОРТ</li>
      <li>Подсказок нет, ответы можно менять до конца</li>
      <li>Прервали? Закрой: время остановится, ответы сохранятся</li>
      <li>Не знаешь? Всё равно ответь: за ошибку баллы не снимаются</li>
    </ul>
    <p class="muted">Решай сам и без калькулятора. Иначе прирост будет ненастоящим.</p>
    <button class="btn wide big" onClick=${start}>Начать мини-тест</button>
  <//>`
}

export function Exam({ which, onClose, onFinish }) {
  const [e, setE] = useState(() => getState().tests[which])
  const [map, setMap] = useState(false)
  const [ending, setEnding] = useState(false)
  const live = useRef(e)
  const top = useRef()
  useBack(onClose)
  const show = (n) => { live.current = n; setE(n) }
  const keep = () => update((s) => (s.tests[which]?.status === 'running' ? { ...s, tests: { ...s.tests, [which]: live.current } } : s))
  const save = (n) => { show(n); keep() }
  useEffect(() => {
    let last = Date.now()
    document.addEventListener('visibilitychange', keep)
    const t = setInterval(() => {
      const passed = Math.round((Date.now() - last) / 1000)
      last = Date.now()
      if (document.hidden || passed > 5) return // экран спал: это время не считаем
      const n = tick(live.current, passed)
      show(n)
      if (n.seconds % 10 < passed) keep() // на диск пишем раз в 10 секунд и после каждого ответа
      if (secondsLeft(n) <= 0) { clearInterval(t); onFinish(n) }
    }, 1000)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', keep); keep() }
  }, [])
  useEffect(() => { top.current?.scrollTo(0, 0) }, [e.at])
  const id = e.ids[e.at]
  const task = getTask(id)
  const left = secondsLeft(e)
  const empty = unanswered(e)
  const last = e.at === e.ids.length - 1
  const sectionStart = e.ids.findIndex((x) => getTask(x).kind === task.kind)
  return html`<div class="full" ref=${top}>
    <div class="full-top">
      <button class="icon-btn" onClick=${onClose} aria-label="Выйти, ответы сохранятся"><${Icon} name="close" /></button>
      <button class="map-btn" onClick=${() => setMap(true)}>${e.at + 1} из ${e.ids.length}</button>
      <span class="grow" />
      <span class=${`timer${left < 300 ? ' low' : ''}`}><${Icon} name="clock" size=${18} />${clock(left)}</span>
    </div>
    <main class="full-body task" key=${e.at}>
      <p class="muted">${KINDS[task.kind].name}</p>
      ${task.passage && html`<${Passage} id=${task.passage} open=${e.at === sectionStart} />`}
      <${Question} task=${task} />
      <${Options} task=${task} order=${e.orders[id]} chosen=${e.answers[id] ?? null} onPick=${(i) => save(answer(live.current, id, i))} />
    </main>
    <footer class="full-foot row">
      <button class="btn quiet" disabled=${e.at === 0} onClick=${() => save(goTo(live.current, e.at - 1))} aria-label="Предыдущий вопрос"><${Icon} name="back" /></button>
      ${last
        ? html`<button class="btn grow" onClick=${() => setEnding(true)}>Завершить</button>`
        : html`<button class=${`btn grow${e.answers[id] === undefined ? ' quiet' : ''}`} onClick=${() => save(goTo(live.current, e.at + 1))}>${e.answers[id] === undefined ? 'Пропустить' : 'Дальше'}</button>`}
    </footer>
    ${map && html`<${Sheet} title="Все вопросы" onClose=${() => setMap(false)}>
      ${Object.keys(KINDS).map((k) => html`<div class="map-row"><p>${KINDS[k].name}</p><div class="map">${e.ids.map((x, i) => getTask(x).kind === k && html`
        <button class=${`${e.answers[x] !== undefined ? 'full-dot' : ''}${i === e.at ? ' here' : ''}`} aria-label=${`Вопрос ${i + 1}${e.answers[x] !== undefined ? ', есть ответ' : ''}`} onClick=${() => { save(goTo(live.current, i)); setMap(false) }}>${i + 1}</button>`)}</div></div>`)}
      <button class="btn wide" onClick=${() => { setMap(false); setEnding(true) }}>Завершить мини-тест</button>
    <//>`}
    ${ending && html`<${Sheet} title="Завершить мини-тест?" onClose=${() => setEnding(false)}>
      <p>${empty ? `Без ответа ${empty} ${plural(empty, 'вопрос', 'вопроса', 'вопросов')}. За ошибку баллы не снимаются, поэтому лучше ответить на всё.` : 'Ответы есть на все вопросы.'} После завершения изменить их нельзя.</p>
      ${empty > 0 && html`<button class="btn wide" onClick=${() => { save(goTo(live.current, e.ids.findIndex((x) => e.answers[x] === undefined))); setEnding(false) }}>К вопросам без ответа</button>`}
      <button class=${`btn wide${empty ? ' quiet' : ''}`} onClick=${() => { sound.streak(); onFinish(live.current) }}>Завершить</button>
    <//>`}
  </div>`
}

export function ExamResult({ exam, before, name, onClose }) {
  const [review, setReview] = useState(false)
  useBack(onClose)
  const gain = before ? exam.right - before.right : null
  const text = `${name}: ${exam.which === 'before' ? 'мини-тест ОРТ до занятий' : 'мини-тест ОРТ после занятий'}, ${exam.right} из ${exam.total}${gain === null ? '' : ` (${signed(gain)})`}.\n`
    + Object.entries(exam.by).map(([k, [a, b]]) => `${KINDS[k].short}: ${a} из ${b}`).join('\n')
  return html`<div class="full">
    <div class="full-top"><button class="icon-btn" onClick=${onClose} aria-label="Закрыть"><${Icon} name="close" /></button><span class="grow" /></div>
    <main class="full-body">
      <h1>${exam.which === 'before' ? 'Точка старта' : gain > 0 ? 'Ты вырос' : 'Второй тест сдан'}</h1>
      <p class="big-score"><b>${exam.right}</b> из ${exam.total}${gain !== null && html`<span class=${gain > 0 ? 'up' : ''}>было ${before.right}, ${gain === 0 ? 'без изменений' : signed(gain)}</span>`}</p>
      <div class="bars">${Object.entries(exam.by).map(([k, [a, b]]) => html`<div class="bar-row">
        <span>${KINDS[k].name}</span><b>${a} из ${b}</b>
        <div class="bar"><i style=${`width:${(a / b) * 100}%`} /></div>
      </div>`)}</div>
      <p class="muted">${exam.which === 'before'
        ? 'Это не прогноз балла на ОРТ, а твоя линейка: с ней сравнишь второй тест. Ошибки вернутся на повторение по пять в день.'
        : 'Задачи здесь тех же типов, что и в уроках, поэтому прирост на самом ОРТ может отличаться.'}</p>
      ${review && html`<div class="mistakes">${exam.missed.map((id) => {
        const t = getTask(id)
        return html`<article class="mistake">
          <${Question} task=${t} />
          <p class="was">${exam.answers[id] === undefined ? 'Ответа не было' : html`Твой ответ: <${Rich}>${t.options[exam.answers[id]]}<//>`}</p>
          <p class="right-line">Верно: <${Rich}>${t.options[t.answer]}<//></p>
          <p><${Rich}>${t.why}<//></p>
        </article>`
      })}</div>`}
    </main>
    <footer class="full-foot">
      ${!review && exam.missed.length > 0 && html`<button class="btn wide big" onClick=${() => setReview(true)}>Разобрать ошибки: ${exam.missed.length}</button>`}
      <button class="btn wide quiet" onClick=${() => shareText(text)}><${Icon} name="share" size=${18} />Отправить результат</button>
    </footer>
  </div>`
}
