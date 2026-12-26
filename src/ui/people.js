// Друзья с общими огоньками, группа и отчёт ведущего.
import { html, useEffect, useState } from '../../vendor/preact-htm.js'
import { getTask, KINDS } from '../content/index.js'
import { addDays, daysText, plural } from '../logic/days.js'
import { TEST_DAY } from '../logic/plan.js'
import { groupReport, reminderText, reportCsv, reportText, round1, signed } from '../logic/report.js'
import { liveStreak, sharedStreak, tier, xpWeek } from '../logic/streak.js'
import { DEMO, link, server, sync } from '../store.js'
import { Rich } from '../text.js'
import { copyText, Flame, Icon, initial, saveFile, Sheet, shareText, sound, toast } from './kit.js'

const attempt = async (job, done) => {
  try { const r = await job(); if (done) toast(done); return r ?? true } catch (e) { toast(e.message); return null }
}
const Offline = ({ status }) => (status === 'offline' ? html`<p class="note"><${Icon} name="clock" size=${20} /><span>Нет связи с сервером. Твой прогресс сохранён на телефоне и отправится сам.</span></p>` : null)
const NoServer = ({ what }) => html`<div class="empty"><${Flame} tier="off" size=${46} /><h2>${what} пока выключены</h2>
  <p class="muted">Сервер ещё не подключён. Уроки, мини-тесты и огонёк работают без него.</p></div>`

function Invite({ title, text, url, share }) {
  return html`<section class="card invite"><h2>${title}</h2><p class="muted">${text}</p>
    <div class="invite-row"><button class="btn grow" onClick=${() => shareText(share, url)}><${Icon} name="share" size=${19} />Отправить ссылку</button>
    <button class="btn quiet" onClick=${() => copyText(url, 'Ссылка скопирована')} aria-label="Скопировать ссылку"><${Icon} name="copy" size=${19} /></button></div></section>`
}

export function Friends({ state, social, today }) {
  useEffect(() => { sync() }, [])
  const [sent, setSent] = useState([])
  if (social.status === 'off') return html`<main class="screen"><h1>Огоньки</h1><${NoServer} what="Общие огоньки" /></main>`
  const rows = social.people.map((p) => ({ ...p, ...{ shared: sharedStreak(state.activeDays, p.active_days, today) } })).sort((a, b) => b.shared.streak - a.shared.streak || a.name.localeCompare(b.name, 'ru'))
  const me = state.activeDays.includes(today)
  const nudge = async (p) => {
    const ok = DEMO || await attempt(() => server.nudge(p.id).then(() => true))
    if (ok) { setSent([...sent, p.id]); sound.right(); toast(`${p.name} увидит напоминание в приложении`) }
  }
  return html`<main class="screen">
    <h1>Огоньки</h1>
    <p class="muted">Общий огонёк растёт, когда в один день занимаетесь вы оба. Пропустил один, и гаснет у обоих.</p>
    <${Offline} status=${social.status} />
    ${rows.map((p) => {
      const them = p.active_days.includes(today)
      const line = p.shared.today ? 'Сегодня занимались оба' : me ? `Ждём: ${p.name}` : them ? `${p.name} ждёт: теперь твоя очередь` : p.shared.streak ? 'Сегодня ещё никто не занимался' : 'Позанимайтесь в один день, и огонёк загорится'
      return html`<article class=${`card friend${p.shared.today ? ' lit' : ''}`} key=${p.id}>
        <span class=${`face big${them ? ' lit' : ''}`}>${initial(p.name)}</span>
        <div class="grow"><b>${p.name}</b><p class="muted">${line}</p>
          ${!them && !p.nudged && !sent.includes(p.id) && html`<button class="chip" onClick=${() => nudge(p)}><${Icon} name="bell" size=${16} />Напомнить</button>`}
          ${!them && (p.nudged || sent.includes(p.id)) && html`<span class="muted small">Напоминание отправлено</span>`}
        </div>
        <div class="shared" title="Дней подряд занимались оба"><${Flame} tier=${p.shared.streak ? tier(p.shared.streak).id : 'off'} size=${26} still=${!p.shared.today} /><b>${p.shared.streak}</b></div>
      </article>`
    })}
    ${!rows.length && html`<div class="empty"><${Flame} tier="off" size=${46} /><h2>Огонёк держат вдвоём</h2><p class="muted">Отправь другу ссылку. Он откроет её, назовёт себя, и вы увидите друг друга здесь.</p></div>`}
    ${(state.invite || DEMO) && html`<${Invite} title="Позвать друга" text="Друг увидит твоё имя, серию и XP. Ошибки и баллы тестов не увидит."
      url=${link('f', state.invite ?? 'DEMO')} share="Давай держать общий огонёк в AkylFlow: урок ОРТ на 6 минут в день." />`}
    ${!state.invite && !DEMO && social.status === 'loading' && html`<p class="muted center">Подключаемся…</p>`}
  </main>`
}

export function Group({ state, social, today }) {
  useEffect(() => { sync() }, [])
  const [code, setCode] = useState('')
  const [title, setTitle] = useState('')
  const [making, setMaking] = useState(false)
  const [report, setReport] = useState(false)
  const [busy, setBusy] = useState(false)
  if (social.status === 'off') return html`<main class="screen"><h1>Группа</h1><${NoServer} what="Группы" /></main>`
  const mates = social.people.filter((p) => p.mate)
  const rows = [
    { id: 'me', name: state.name, me: true, week: xpWeek(state.xpByDay, today), streak: state.streak, lit: state.activeDays.includes(today) },
    ...mates.map((p) => ({ id: p.id, name: p.name, week: xpWeek(p.xp_by_day, today), streak: liveStreak(p, today), lit: p.active_days.includes(today) })),
  ].sort((a, b) => b.week - a.week || b.streak - a.streak)
  const top = Math.max(1, rows[0].week)
  const run = async (job, done) => { setBusy(true); const r = await attempt(job, done); setBusy(false); return r }
  return html`<main class="screen">
    <h1>${state.group?.title ?? 'Группа'}</h1>
    <${Offline} status=${social.status} />
    ${state.group && html`
      <p class="muted">${rows.filter((r) => r.lit).length} из ${rows.length} уже занимались сегодня. Счёт за 7 дней:</p>
      <ol class="board">${rows.map((r, i) => html`<li class=${r.me ? 'me' : ''} key=${r.id}>
        <span class="place">${i + 1}</span><span class=${`face${r.lit ? ' lit' : ''}`}>${initial(r.name)}</span>
        <div class="grow"><b>${r.name}${r.me ? ' (ты)' : ''}</b><div class="bar"><i style=${`width:${(r.week / top) * 100}%`} /></div></div>
        <span class="board-num"><b>${r.week} XP</b><span class="muted">${r.streak ? daysText(r.streak) : 'нет серии'}</span></span></li>`)}</ol>
      <${Invite} title="Позвать в группу" text=${`Код группы: ${state.group.code}. Участники видят имена, серию и XP друг друга. Баллы тестов видит только ведущий.`} url=${link('g', state.group.code)} share=${`Группа «${state.group.title}» в AkylFlow: готовимся к ОРТ вместе.`} />
      ${!DEMO && html`<button class="link quiet-link" onClick=${() => confirm(`Выйти из группы «${state.group.title}»?`) && run(server.leaveGroup, 'Ты вышел из группы')}>Выйти из группы</button>`}`}
    ${!state.group && html`<section class="card"><h2>Войти в группу</h2><p class="muted">Код даёт ведущий. Участники увидят твоё имя, серию и XP, а ведущий ещё и результаты.</p>
      <form class="inline" onSubmit=${async (e) => { e.preventDefault(); if (await run(() => server.joinGroup(code))) { setCode(''); toast('Ты в группе') } }}>
        <input class="input" value=${code} maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="6 знаков" aria-label="Код группы" onInput=${(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
        <button class="btn" disabled=${code.length !== 6 || busy}>Войти</button></form></section>`}

    ${social.owns.length > 0 && html`<h2 class="section">Группы, которые ты ведёшь</h2>
      ${social.owns.map((g) => html`<section class="card own"><div class="grow"><b>${g.title}</b><p class="muted">Код ${g.code}, ${g.size} ${plural(g.size, 'ученик', 'ученика', 'учеников')}</p></div>
        <button class="btn small quiet" onClick=${() => shareText(`Группа «${g.title}» в AkylFlow: урок ОРТ на 6 минут в день.`, link('g', g.code))}><${Icon} name="share" size=${18} />Позвать</button></section>`)}
      <button class="btn wide" onClick=${() => setReport(true)}><${Icon} name="chart" size=${20} />Открыть отчёт</button>`}
    ${!DEMO && (making ? html`<section class="card"><h2>Новая группа</h2><p class="muted">Ты станешь ведущим: увидишь, кто занимается и какие баллы за мини-тесты.</p>
      <form class="inline" onSubmit=${async (e) => { e.preventDefault(); if (await run(() => server.createGroup(title), 'Группа создана, отправь ссылку ученикам')) { setMaking(false); setTitle('') } }}>
        <input class="input" value=${title} maxlength="40" placeholder="Например, 11 класс" aria-label="Название группы" onInput=${(e) => setTitle(e.target.value)} />
        <button class="btn" disabled=${!title.trim() || busy}>Создать</button></form></section>`
    : html`<button class="link quiet-link" onClick=${() => setMaking(true)}>${social.owns.length ? 'Создать ещё группу' : 'Я веду группу: создать свою'}</button>`)}
    ${report && html`<${Report} today=${today} onClose=${() => setReport(false)} />`}
  </main>`
}

function Report({ today, onClose }) {
  const [groups, setGroups] = useState(null)
  const [error, setError] = useState('')
  const [only, setOnly] = useState('all')
  useEffect(() => { server.report().then(setGroups, (e) => setError(e.message)) }, [])
  if (!groups) return html`<${Sheet} wide title="Отчёт" onClose=${onClose}><p class=${error ? 'warn' : 'muted'}>${error || 'Собираем…'}</p><//>`
  const shown = groups.filter((g) => only === 'all' || g.code === only)
  const members = shown.flatMap((g) => g.members.map((m) => ({ ...m, group: g.title })))
  const r = groupReport(members, today)
  const window14 = Array.from({ length: TEST_DAY }, (_, i) => addDays(r.first, i + Math.max(0, r.day - TEST_DAY)))
  const name = only === 'all' && groups.length > 1 ? 'все группы' : shown[0]?.title ?? ''
  const url = link('g', shown[0]?.code ?? '').split('#')[0]
  return html`<${Sheet} wide title="Отчёт" onClose=${onClose}>
    ${DEMO && html`<p class="note">Это пример: имена и числа выдуманы.</p>`}
    ${groups.length > 1 && html`<div class="seg scroll">${[{ code: 'all', title: 'Все группы' }, ...groups].map((g) => html`<button class=${only === g.code ? 'on' : ''} onClick=${() => setOnly(g.code)}>${g.title}</button>`)}</div>`}
    ${!r.total ? html`<p class="muted">Пока никто не вступил. Отправь ученикам ссылку группы.</p>` : html`
    <dl class="numbers">
      <div><dt>Занимались сегодня</dt><dd>${r.today} <small>из ${r.total}</small></dd></div>
      <div><dt>Сегодня или вчера</dt><dd>${r.alive} <small>из ${r.total}</small></dd></div>
      <div><dt>Мини-тест до</dt><dd>${r.avgBefore === null ? '–' : String(round1(r.avgBefore)).replace('.', ',')} <small>${r.before} чел.</small></dd></div>
      <div><dt>Мини-тест после</dt><dd>${r.avgAfter === null ? '–' : String(round1(r.avgAfter)).replace('.', ',')} <small>${r.after} чел.</small></dd></div>
      <div class="main"><dt>Средний прирост из 30</dt><dd>${signed(r.gain)} <small>${r.gainFrom ? `по ${r.gainFrom} ${plural(r.gainFrom, 'ученику', 'ученикам', 'ученикам')}, кто сдал оба` : 'ещё никто не сдал оба'}</small></dd></div>
    </dl>
    <div class="actions">
      <button class="btn small" onClick=${() => copyText(reminderText(r, url), 'Напоминание скопировано')}><${Icon} name="bell" size=${17} />Напомнить тем, кто молчит</button>
      <button class="btn small quiet" onClick=${() => copyText(reportText(r, today, name), 'Отчёт скопирован')}><${Icon} name="copy" size=${17} />Скопировать</button>
      <button class="btn small quiet" onClick=${() => saveFile(`akylflow-${today}.csv`, new Blob([reportCsv(r)], { type: 'text/csv;charset=utf-8' }))}><${Icon} name="down" size=${17} />Таблица CSV</button>
    </div>
    <h3>Ученики, день ${r.day}</h3>
    <ul class="pupils">${r.rows.map((x) => html`<li key=${x.id}>
      <div class="pupil-top"><b>${x.name}</b>${x.random && html`<span class="tag bad" title="Меньше 5 секунд на задачу и мало верных">похоже, кликает</span>`}
        <span class="grow" />${x.gain !== null ? html`<b class=${x.gain > 0 ? 'up' : ''}>${x.before.right} → ${x.after.right} (${signed(x.gain)})</b>` : html`<span class="muted">тест: ${x.before ? x.before.right : '–'} → ${x.after ? x.after.right : '–'}</span>`}</div>
      <div class="dots" role="img" aria-label=${`Занимался ${daysText(x.days.length)}`}>${window14.map((d) => html`<i class=${x.days.includes(d) ? 'on' : d > today ? 'ahead' : ''} />`)}</div>
      <p class="muted small">Уроков ${x.lessons} из 15${x.share === null ? '' : `, верно с первого раза ${Math.round(x.share * 100)}%, ${Math.round(x.perTask)} с на задачу`}${x.silent > 1 ? `, молчит ${daysText(x.silent)}` : ''}</p>
      ${!DEMO && html`<button class="link small quiet-link" onClick=${async () => { if (confirm(`Убрать из группы: ${x.name}?`) && await attempt(() => server.kick(x.id).then(() => true), 'Убрали из группы')) setGroups(await server.report()) }}>Убрать из группы</button>`}</li>`)}</ul>
    ${r.topics.length > 0 && html`<h3>Где теряют баллы</h3><div class="bars">${r.topics.map((t) => html`<div class="bar-row"><span>${KINDS[t.kind]?.name ?? t.kind}</span><b>${Math.round(t.share * 100)}%</b><div class="bar"><i style=${`width:${t.share * 100}%`} /></div></div>`)}</div>
      <p class="muted small">Доля верных с первого раза, от слабого раздела к сильному.</p>`}
    ${r.hardest.length > 0 && html`<h3>Самые трудные задачи</h3><ol class="hardest">${r.hardest.map((h) => { const t = getTask(h.id); return t && html`<li><span><${Rich}>${t.kind === 'compare' ? `${t.given ? `${t.given}: ` : ''}${t.a} или ${t.b}` : t.q}<//></span><b>${h.n} ${plural(h.n, 'ошибка', 'ошибки', 'ошибок')}</b></li>` })}</ol>`}
    ${!DEMO && (only !== 'all' || groups.length === 1) ? html`<button class="link quiet-link" onClick=${async () => { const g = shown[0]; if (confirm(`Удалить группу «${g.title}»? Прогресс учеников останется у них, но отчёт пропадёт.`) && await attempt(() => server.deleteGroup(g.code).then(() => true), 'Группа удалена')) onClose() }}>Удалить группу «${shown[0]?.title}»</button>` : null}`}
  <//>`
}
