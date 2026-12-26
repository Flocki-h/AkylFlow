// Урок, повторение ошибок и тренировка: приём → задачи → разбор каждой → ошибки ещё раз в конце.
import { html, useEffect, useRef, useState } from '../../vendor/preact-htm.js'
import { KINDS, getLesson, getTask } from '../content/index.js'
import { plural } from '../logic/days.js'
import { next, pick } from '../logic/session.js'
import { getState, update } from '../store.js'
import { Rich } from '../text.js'
import { Flame, Icon, sound, useBack } from './kit.js'
import { Options, Passage, Question } from './task.js'
import { TutorChat, useTutor } from './tutor.js'

export const Trick = ({ trick }) => html`<div class="trick">
  <p class="trick-text"><${Rich}>${trick.text}<//></p>
  <ul>${trick.steps.map((s) => html`<li><${Rich}>${s}<//></li>`)}</ul>
  <div class="example"><b>Пример</b><p><${Rich}>${trick.example}<//></p></div>
</div>`

export function Lesson({ onClose, onDone }) {
  const [s, setS] = useState(() => getState().session)
  const lesson = s.mode === 'lesson' ? getLesson(s.ref) : null
  const [intro, setIntro] = useState(Boolean(lesson) && s.at === 0 && s.state === 'ask' && !s.tries.length)
  const [chat, setChat] = useState(false)
  const [textOpen, setTextOpen] = useState(true)
  const tutor = useTutor()
  const seconds = useRef(s.seconds)
  const top = useRef()
  const sheet = useRef()
  useBack(onClose)

  // Время идёт, только пока экран виден. Занятие сохраняется: если телефон закроет вкладку, продолжишь с того же места.
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden && !intro) seconds.current++ }, 1000)
    return () => clearInterval(t)
  }, [intro])
  const save = (n) => { const x = { ...n, seconds: seconds.current }; setS(x); update((st) => ({ ...st, session: x })) }
  useEffect(() => { top.current?.scrollTo(0, 0) }, [s.at, intro])

  const item = s.queue[s.at]
  const task = item && getTask(item.id)
  const over = s.state === 'right' || s.state === 'shown'
  const choose = (i) => {
    const n = pick(s, task, i)
    if (n === s) return
    save(n)
    if (n.state === 'right') (n.combo >= 3 ? sound.combo : sound.right)()
    else sound.wrong()
  }
  const go = () => {
    const n = next(s, getTask)
    if (n.done) return onDone(n, seconds.current)
    setTextOpen(getTask(n.queue[n.at].id).passage !== task.passage)
    save(n)
  }
  useEffect(() => {
    if (!over || chat) return
    sheet.current?.focus({ preventScroll: true })
    const key = (e) => { if (e.key === 'Enter' && !e.target.closest?.('button')) go() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [over, chat, s.at])

  const title = lesson?.title ?? (s.mode === 'review' ? 'Повторение ошибок' : 'Тренировка')
  if (intro) {
    return html`<div class="full" ref=${top}>
      <div class="full-top"><button class="icon-btn" onClick=${onClose} aria-label="Закрыть урок"><${Icon} name="close" /></button><span class="grow" /></div>
      <main class="full-body">
        <p class="muted">${KINDS[lesson.kind].name}</p>
        <h1>${lesson.title}</h1>
        <${Trick} trick=${lesson.trick} />
      </main>
      <footer class="full-foot"><button class="btn wide big" onClick=${() => setIntro(false)}>К задачам</button></footer>
    </div>`
  }
  return html`<div class="full" ref=${top}>
    <div class="full-top">
      <button class="icon-btn" onClick=${onClose} aria-label="Закрыть, прогресс сохранится"><${Icon} name="close" /></button>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax=${s.queue.length} aria-valuenow=${s.at} aria-label="Сколько пройдено"><i style=${`width:${((s.at + (over ? 1 : 0)) / s.queue.length) * 100}%`} /></div>
      <span class=${`combo${s.combo >= 2 ? ' on' : ''}`} key=${s.combo} title="Верных подряд"><${Flame} tier=${s.combo >= 4 ? 'blaze' : s.combo >= 2 ? 'fire' : 'off'} size=${18} />${s.combo}</span>
    </div>
    <main class="full-body task" key=${s.at}>
      <p class="muted">${item.again ? 'Ещё раз: здесь была ошибка' : `${title}, ${s.at + 1} из ${s.total}`}</p>
      ${task.passage && html`<${Passage} id=${task.passage} open=${textOpen} />`}
      <${Question} task=${task} />
      <${Options} task=${task} order=${item.order} tries=${s.tries} reveal=${over} locked=${over} onPick=${choose} />
      ${s.state === 'hint' && html`<div class="hint" role="status">
        <b>Не то. Подсказка</b><p><${Rich}>${task.hint}<//></p>
        ${tutor && html`<button class="btn small quiet" onClick=${() => setChat(true)}><${Icon} name="chat" size=${18} />Спросить ИИ-тьютора</button>`}
      </div>`}
    </main>
    ${over && html`<div class=${`verdict ${s.state}`} role="status" tabindex="-1" ref=${sheet}>
      <div class="verdict-in">
        <div class="verdict-head">
          <b>${s.state === 'shown' ? 'Разберём' : s.combo >= 3 ? `Верно, ${s.combo} подряд` : 'Верно'}</b>
          ${s.gain > 0 && html`<span>+${s.gain} XP</span>`}
        </div>
        <p><${Rich}>${task.why}<//></p>
        ${s.state === 'shown' && html`<p class="small">Эта задача вернётся в конце, реши её сам.</p>`}
        <div class="verdict-row">
          ${tutor && html`<button class="btn quiet" onClick=${() => setChat(true)} aria-label="Спросить ИИ-тьютора"><${Icon} name="chat" /></button>`}
          <button class=${`btn grow ${s.state === 'right' ? 'ok' : ''}`} onClick=${go}>Дальше</button>
        </div>
      </div>
    </div>`}
    ${chat && html`<${TutorChat} task=${task} picked=${s.tries} revealed=${over} onClose=${() => setChat(false)} />`}
  </div>`
}

const FEEL = ['Трудно', 'В самый раз', 'Легко']
export function LessonResult({ result, onRate, onShare, onClose }) {
  const [feel, setFeel] = useState(null)
  const { right, total, xp, coins, extended, streak, missed, mode } = result
  useBack(onClose)
  const headline = extended ? (streak === 1 ? 'Огонёк зажжён' : `${streak} ${plural(streak, 'день', 'дня', 'дней')} подряд`) : mode === 'lesson' ? 'Урок пройден' : 'Готово'
  return html`<div class="full result">
    <main class="full-body center">
      <${Flame} tier=${extended ? (streak >= 30 ? 'blaze' : streak >= 3 ? 'fire' : 'spark') : 'fire'} size=${104} />
      <h1>${headline}</h1>
      <p class="score">С первого раза: <b>${right} из ${total}</b></p>
      <div class="gains">${xp > 0 && html`<span class="tag xp">+${xp} XP</span>`}${coins > 0 && html`<span class="tag gold"><${Icon} name="coin" size=${18} />+${coins}</span>`}</div>
      ${missed.length > 0 && html`<p class="muted">${missed.length === 1 ? 'Одна задача вернётся' : `${missed.length} ${plural(missed.length, 'задача вернётся', 'задачи вернутся', 'задач вернутся')}`} завтра на повторение.</p>`}
      ${mode === 'lesson' && html`<div class="rate">
        <p>Как тебе урок?</p>
        <div class="seg">${FEEL.map((t, i) => html`<button class=${feel === i ? 'on' : ''} aria-pressed=${feel === i} onClick=${() => { setFeel(i); onRate(i) }}>${t}</button>`)}</div>
      </div>`}
    </main>
    <footer class="full-foot">
      <button class="btn wide big" onClick=${onClose}>Продолжить</button>
      ${extended && html`<button class="link" onClick=${onShare}><${Icon} name="share" size=${18} />Показать огонёк друзьям</button>`}
    </footer>
  </div>`
}
