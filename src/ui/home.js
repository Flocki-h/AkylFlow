// Главный экран: огонёк, что делать сегодня, тропа из 15 уроков между двумя мини-тестами.
import { html, useState } from '../../vendor/preact-htm.js'
import { KINDS, LESSONS } from '../content/index.js'
import { addDays, dateText, daysText, duration, msUntilMidnight, plural, weekday } from '../logic/days.js'
import { secondsLeft, unanswered } from '../logic/exam.js'
import { lessonPlan, testPlan } from '../logic/plan.js'
import { chestReady, DAY_GOAL, openChest, reviewToday } from '../logic/progress.js'
import { canRepair, DAY_TASKS, repair, REPAIR_PRICE, tier } from '../logic/streak.js'
import { HAS_SERVER, DEMO, update, useNow } from '../store.js'
import { Flame, Icon, initial, Ring, Sheet, sound, Sparks, toast } from './kit.js'
import { Trick } from './lesson.js'

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function Hero({ state, today }) {
  const now = useNow()
  const lit = state.activeDays.includes(today)
  const t = tier(state.streak)
  const monday = addDays(today, -weekday(today))
  const done = state.tasksByDay[today] ?? 0
  return html`<section class=${`hero${lit ? ' lit' : ''}`}>
    <${Flame} tier=${lit ? t.id : 'off'} size=${78} />
    <div class="hero-text">
      ${state.streak ? html`<p class="hero-num">${state.streak}</p><p class="hero-days">${plural(state.streak, 'день', 'дня', 'дней')} подряд</p>` : html`<p class="hero-num word">Зажги огонёк</p>`}
      <p class="hero-note">${lit ? 'Огонёк горит до завтрашней полуночи'
        : done && done < DAY_TASKS ? `Ещё ${DAY_TASKS - done} ${plural(DAY_TASKS - done, 'задача', 'задачи', 'задач')}, и день засчитан`
          : state.streak ? `Погаснет через ${duration(msUntilMidnight(now))}` : 'Шесть задач, шесть минут'}</p>
    </div>
    <ol class="week">${DAYS.map((name, i) => {
      const d = addDays(monday, i)
      const kind = state.activeDays.includes(d) ? 'on' : state.frozenDays.includes(d) ? 'ice' : d === today ? 'now' : ''
      const say = { on: 'занимался', ice: 'спасла заморозка', now: 'сегодня', '': d > today ? 'впереди' : 'пропуск' }[kind]
      return html`<li class=${kind}><span>${name}</span><i role="img" aria-label=${say}>${kind === 'on' ? html`<${Flame} size=${15} still />` : kind === 'ice' ? html`<${Icon} name="snow" size=${15} />` : ''}</i></li>`
    })}</ol>
  </section>`
}

/** Одно главное действие на сегодня. */
function mainStep({ state, plan, tests, due }) {
  for (const which of ['before', 'after']) {
    const e = state.tests[which]
    if (tests[which] === 'running') return { kind: 'exam', which, title: 'Мини-тест не закончен', about: `Без ответа ${unanswered(e)} из 30, осталось ${duration(secondsLeft(e) * 1000)}`, button: 'Продолжить мини-тест' }
  }
  if (state.session) return { kind: 'resume', title: state.session.mode === 'lesson' ? LESSONS.find((l) => l.id === state.session.ref).title : 'Занятие не закончено', about: `Остановился на задаче ${Math.min(state.session.at + 1, state.session.queue.length)} из ${state.session.queue.length}`, button: 'Продолжить' }
  if (tests.after === 'open') return { kind: 'exam', which: 'after', title: 'Итоговый мини-тест', about: '30 вопросов, 43 минуты. Узнай, насколько вырос.', button: 'Пройти мини-тест' }
  if (state.group && tests.before === 'open' && !plan.doneCount) return { kind: 'exam', which: 'before', title: 'Начни с мини-теста', about: '30 вопросов, 43 минуты. Без него не узнаешь, насколько вырос.', button: 'Пройти мини-тест' }
  if (plan.current) {
    const n = LESSONS.indexOf(plan.current) + 1
    return { kind: 'lesson', lesson: plan.current, title: plan.current.title, about: `Урок ${n} из 15, ${KINDS[plan.current.kind].name.toLowerCase()}, около 6 минут${plan.behind > 1 ? `. Можно догнать ${plan.behind} ${plural(plan.behind, 'урок', 'урока', 'уроков')}` : ''}`, button: 'Начать урок' }
  }
  if (due.length) return { kind: 'review', title: 'Повторение ошибок', about: `${due.length} ${plural(due.length, 'задача ждёт', 'задачи ждут', 'задач ждут')} второго раунда`, button: 'Повторить' }
  const rest = plan.all ? 'Все 15 уроков пройдены. Держи огонёк тренировкой.' : `Следующий урок откроется ${dateText(plan.items.find((x) => x.status === 'locked').opens)}.`
  return { kind: 'train', title: plan.all ? 'Тропа пройдена' : 'На сегодня уроки закончились', about: rest, button: 'Потренироваться: 6 задач' }
}

const OFFSETS = [50, 71, 80, 68, 46, 27, 20, 33, 55, 74, 80, 65, 43, 25, 21, 36, 54]
const ROW = 92
const curve = (from, to) => {
  let d = ''
  for (let i = from; i < to; i++) {
    const [x1, y1, x2, y2] = [OFFSETS[i], i * ROW + ROW / 2, OFFSETS[i + 1], (i + 1) * ROW + ROW / 2]
    d += `${i === from ? `M${x1} ${y1}` : ''}C${x1} ${y1 + ROW / 2} ${x2} ${y2 - ROW / 2} ${x2} ${y2}`
  }
  return d
}
function Trail({ state, plan, tests, onLesson, onExam }) {
  const nodes = [
    { key: 'before', test: 'before', title: 'Мини-тест до', status: tests.before },
    ...plan.items.map((x, i) => ({ key: x.lesson.id, lesson: x.lesson, title: x.lesson.title, n: i + 1, status: x.status, opens: x.opens })),
    { key: 'after', test: 'after', title: 'Мини-тест после', status: tests.after, opens: tests.opens },
  ]
  const reached = plan.current ? LESSONS.indexOf(plan.current) + 1 : plan.doneCount
  const firstLocked = nodes.find((n) => n.status === 'locked')
  const note = (n) => {
    if (n.test) {
      const e = state.tests[n.test]
      if (e?.status === 'done') return `${e.right} из 30`
      if (n.status === 'running') return 'не закончен'
      return n.status === 'locked' ? `откроется ${dateText(n.opens)}` : n.test === 'before' ? 'узнай свою точку старта' : 'открыт'
    }
    if (n.status === 'done') return `${state.lessons[n.key].right} из 6 с первого раза`
    if (n.status === 'current') return 'сегодня'
    return n === firstLocked ? `откроется ${dateText(n.opens)}` : KINDS[n.lesson.kind].short.toLowerCase()
  }
  return html`<section class="trail" style=${`height:${nodes.length * ROW}px`} aria-label="Тропа: 15 уроков и два мини-теста">
    <svg viewBox=${`0 0 100 ${nodes.length * ROW}`} preserveAspectRatio="none" aria-hidden="true">
      <path class="way" d=${curve(0, nodes.length - 1)} vector-effect="non-scaling-stroke" />
      ${reached > 0 && html`<path class="walked" d=${curve(0, reached)} vector-effect="non-scaling-stroke" />`}
    </svg>
    ${nodes.map((n, i) => {
      const closed = n.status === 'locked' || n.status === 'waiting'
      const here = n.status === 'current'
      const left = OFFSETS[i] >= 50
      const open = () => (n.test ? onExam(n.test) : onLesson(n.lesson, n.status))
      return html`<div class=${`stop ${n.status}${n.test ? ' test' : ''}${left ? ' left' : ''}`} style=${`top:${i * ROW}px;--x:${OFFSETS[i]}%`} key=${n.key}>
        <button class="node" disabled=${closed} onClick=${open} aria-label=${`${n.test ? '' : `Урок ${n.n}. `}${n.title}, ${note(n) || 'закрыт'}`}>
          ${here ? html`<${Flame} tier="fire" size=${40} />` : n.test ? html`<${Icon} name=${closed ? 'lock' : 'flag'} size=${26} />` : n.status === 'done' ? html`<${Icon} name="check" size=${26} />` : n.n}
        </button>
        <div class="stop-text"><b>${n.title}</b><span>${note(n)}</span></div>
      </div>`
    })}
  </section>`
}

export function Home({ state, social, today, open }) {
  const plan = lessonPlan(state, LESSONS, today)
  const tests = testPlan(state, today)
  const due = reviewToday(state, today)
  const step = mainStep({ state, plan, tests, due })
  const xp = state.xpByDay[today] ?? 0
  const ready = chestReady(state, today)
  const [reward, setReward] = useState(null)
  const [peek, setPeek] = useState(null)
  const mates = social.people.filter((p) => p.mate)
  const lit = state.activeDays.includes(today)
  const act = () => ({ exam: () => open.exam(step.which), resume: open.resume, lesson: () => open.lesson(step.lesson), review: open.review, train: open.train }[step.kind])()
  return html`<main class="screen">
    <header class="topbar">
      <h1 class="logo">Akyl<span>Flow</span></h1>
      <span class="grow" />
      <span class="tag ice" title="Заморозки спасают огонёк, если пропустишь день"><${Icon} name="snow" size=${17} />${state.freezes}</span>
      <span class="tag gold" title="Монеты"><${Icon} name="coin" size=${17} />${state.coins}</span>
    </header>
    <${Hero} state=${state} today=${today} />

    ${social.nudges.length > 0 && !lit && html`<p class="note fire"><${Icon} name="bell" size=${20} /><span><b>${social.nudges.join(', ')}</b> ${social.nudges.length > 1 ? 'напоминают' : 'напоминает'}: общий огонёк ждёт тебя.</span></p>`}
    ${canRepair(state, today) && html`<section class="card repair">
      <div class="grow"><b>Огонёк погас на ${state.lostStreak}-м дне</b><p class="muted">Вернуть его можно только сегодня.</p></div>
      <button class="btn small" disabled=${state.coins < REPAIR_PRICE} onClick=${() => { update((s) => repair(s, today)); sound.streak(); toast(`Огонёк вернулся: ${daysText(state.lostStreak)}`) }}><${Icon} name="coin" size=${17} />${REPAIR_PRICE}</button>
    </section>`}

    <section class="card today">
      <h2>${step.title}</h2>
      <p class="muted">${step.about}</p>
      <button class="btn wide big" onClick=${act}>${step.button}</button>
      ${step.kind === 'exam' && step.which === 'before' && tests.before === 'open' && plan.current && html`<button class="link" onClick=${() => open.lesson(plan.current)}>Сначала короткий урок</button>`}
    </section>

    <section class="card goal">
      <${Ring} share=${xp / DAY_GOAL}>${xp >= DAY_GOAL ? html`<${Icon} name="check" />` : xp}<//>
      <div class="grow"><b>${xp >= DAY_GOAL ? 'Цель дня выполнена' : `Цель дня: ${DAY_GOAL} XP`}</b>
        <p class="muted">${ready ? 'Открой сундук' : state.chestDay === today ? 'Новый сундук завтра' : `Ещё ${DAY_GOAL - xp} XP, и откроется сундук`}</p></div>
      <button class=${`chest${ready ? ' ready' : ''}`} disabled=${!ready} aria-label="Сундук дня" onClick=${() => { const [s, r] = openChest(state, today); update(() => s); setReward(r); sound.chest() }}><${Icon} name="chest" size=${30} /></button>
    </section>

    ${due.length > 0 && step.kind !== 'review' && html`<button class="card line" onClick=${open.review}><${Icon} name="repeat" /><span class="grow"><b>Повторить ошибки</b><span class="muted">${due.length} ${plural(due.length, 'задача', 'задачи', 'задач')} на сегодня</span></span><${Icon} name="next" size=${18} /></button>`}
    ${tests.before === 'open' && !(step.kind === 'exam') && html`<button class="card line" onClick=${() => open.exam('before')}><${Icon} name="flag" /><span class="grow"><b>Мини-тест: точка старта</b><span class="muted">30 вопросов, 43 минуты</span></span><${Icon} name="next" size=${18} /></button>`}

    ${mates.length > 0 && html`<section class="card mates">
      <div class="mates-row">${[{ id: 'me', name: state.name, active_days: state.activeDays }, ...mates].slice(0, 7).map((p) => html`<span class=${`face${p.active_days.includes(today) ? ' lit' : ''}`} title=${p.name}>${initial(p.name)}</span>`)}</div>
      <p><b>${mates.filter((p) => p.active_days.includes(today)).length + (lit ? 1 : 0)} из ${mates.length + 1}</b> в группе уже занимались сегодня</p>
    </section>`}

    <h2 class="section">Тропа к ОРТ</h2>
    <${Trail} state=${state} plan=${plan} tests=${tests} onExam=${open.exam}
      onLesson=${(l, status) => (status === 'done' ? setPeek(l) : open.lesson(l))} />
    ${plan.doneCount > 0 && step.kind !== 'train' && html`<button class="btn wide quiet" onClick=${open.train}>Потренироваться: 6 задач вперемешку</button>`}
    ${!HAS_SERVER && !DEMO && html`<p class="muted small center">Прогресс хранится на этом телефоне.</p>`}

    ${reward && html`<${Sheet} title="Сундук дня" onClose=${() => setReward(null)}><${Sparks} /><div class="center reward">
      <${Icon} name=${reward.freeze ? 'snow' : 'coin'} size=${54} /><h3>${reward.freeze ? 'Заморозка' : `${reward.coins} ${plural(reward.coins, 'монета', 'монеты', 'монет')}`}</h3>
      <p class="muted">${reward.freeze ? 'Спасёт огонёк, если пропустишь день.' : 'Хватит 50, чтобы купить заморозку в профиле.'}</p></div>
      <button class="btn wide" onClick=${() => setReward(null)}>Забрать</button><//>`}
    ${peek && html`<${Sheet} title=${peek.title} onClose=${() => setPeek(null)}><${Trick} trick=${peek.trick} />
      <button class="btn wide" onClick=${() => { const l = peek; setPeek(null); open.repeat(l) }}>Пройти ещё раз</button>
      <p class="muted small">За уже решённые задачи XP второй раз не даётся.</p><//>`}
  </main>`
}
