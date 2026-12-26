import config from '../../config.js'
import { html, useState } from '../../vendor/preact-htm.js'
import { addDays, dayKey, weekday } from '../logic/days.js'
import { achievements } from '../logic/progress.js'
import { buyFreeze, FREEZE_PRICE, MAX_FREEZES, sharedStreak } from '../logic/streak.js'
import { DEMO, demo, eraseAll, HAS_SERVER, link, sync, update } from '../store.js'
import { copyText, Flame, Icon, initial, setSound, Sheet, sound, toast } from './kit.js'
import { shareStreak } from './share.js'

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
export const cleanName = (s) => s.replace(/[<>\s]+/g, ' ').trimStart().slice(0, 24)

export function Profile({ state, social, today }) {
  const [edit, setEdit] = useState(null)
  const [erase, setErase] = useState(false)
  const [busy, setBusy] = useState(false)
  const best = Math.max(0, ...social.people.map((p) => sharedStreak(state.activeDays, p.active_days, today).streak))
  const list = achievements(state, best)
  const start = addDays(today, -weekday(today) - 28)
  const days = Array.from({ length: 35 }, (_, i) => addDays(start, i))
  const site = location.origin + location.pathname
  return html`<main class="screen">
    <section class="me">
      <span class="face huge lit">${initial(state.name)}</span>
      <div class="grow"><h1>${state.name}</h1>${!DEMO && html`<button class="link quiet-link" onClick=${() => setEdit(state.name)}>Изменить имя</button>`}</div>
    </section>
    ${state.moved && html`<p class="note"><${Icon} name="repeat" size=${20} /><span>Этот прогресс перенесли на другое устройство. Здесь он больше не сохраняется на сервере.</span></p>`}
    <dl class="numbers four">
      <div><dt>Серия</dt><dd>${state.streak}</dd></div><div><dt>Рекорд</dt><dd>${state.longest}</dd></div>
      <div><dt>XP</dt><dd>${state.xp}</dd></div><div><dt>Уроков</dt><dd>${Object.keys(state.lessons).length}</dd></div>
    </dl>
    ${state.streak > 0 && html`<button class="btn wide fire" disabled=${busy} onClick=${async () => { setBusy(true); await shareStreak(state, state.invite ? link('f', state.invite) : site).catch(() => toast('Картинка не получилась')); setBusy(false) }}><${Icon} name="share" size=${20} />Огонёк в сторис</button>`}

    <h2 class="section">Последние пять недель</h2>
    <div class="calendar card">${DAYS.map((d) => html`<span class="cal-head">${d}</span>`)}
      ${days.map((d) => { const kind = state.activeDays.includes(d) ? 'on' : state.frozenDays.includes(d) ? 'ice' : d > today ? 'ahead' : ''
        return html`<span class=${`cal ${kind}${d === today ? ' now' : ''}`} aria-label=${`${Number(d.slice(8))}${kind === 'on' ? ', занимался' : ''}`}>${Number(d.slice(8))}</span>` })}</div>

    <h2 class="section">Достижения: ${list.filter((a) => a.done).length} из ${list.length}</h2>
    <ul class="medals">${list.map((a) => html`<li class=${a.done ? 'done' : ''} key=${a.id}>
      <${Flame} tier=${a.done ? 'fire' : 'off'} size=${26} still /><div class="grow"><b>${a.title}</b><p class="muted">${a.about}</p></div>
      <span class="muted">${a.done ? html`<${Icon} name="check" size=${20} />` : `${a.have} из ${a.need}`}</span></li>`)}</ul>

    <h2 class="section">На монеты</h2>
    <section class="card line-card"><span class="tag ice"><${Icon} name="snow" size=${22} /></span>
      <div class="grow"><b>Заморозка</b><p class="muted">Спасает огонёк, если пропустишь день. Сейчас ${state.freezes} из ${MAX_FREEZES}.</p></div>
      <button class="btn small" disabled=${state.coins < FREEZE_PRICE || state.freezes >= MAX_FREEZES} onClick=${() => { update(buyFreeze); sound.right(); toast('Заморозка твоя') }}><${Icon} name="coin" size=${17} />${FREEZE_PRICE}</button></section>
    <p class="muted small">Монеты дают за уроки, мини-тесты и сундук дня.</p>

    <h2 class="section">Настройки</h2>
    <section class="card list">
      <label class="setting"><span>Звуки и вибрация</span><input type="checkbox" class="switch" checked=${state.sound} onChange=${(e) => { update((s) => ({ ...s, sound: e.target.checked })); setSound(e.target.checked) }} /></label>
      ${HAS_SERVER && state.restore && !state.moved && html`<button class="setting" onClick=${() => copyText(link('r', state.restore), 'Ссылка скопирована. Открой её на новом телефоне')}><span>Перенести на другой телефон</span><${Icon} name="copy" size=${20} /></button>
        <p class="muted small">Ссылка открывает твой прогресс. Не показывай её никому.</p>`}
      <a class="setting" href=${config.REPO_URL} target="_blank" rel="noopener"><span>О проекте и код</span><${Icon} name="next" size=${18} /></a>
      ${!DEMO && html`<button class="setting danger" onClick=${() => setErase(true)}><span>Удалить мои данные</span><${Icon} name="trash" size=${20} /></button>`}
    </section>
    ${DEMO && html`<section class="card"><h2>Для показа</h2><div class="actions"><button class="btn small" onClick=${demo.nextDay}>Следующий день</button><button class="btn small quiet" onClick=${demo.restart}>Начать показ заново</button></div></section>`}

    ${edit !== null && html`<${Sheet} title="Имя" onClose=${() => setEdit(null)}>
      <form onSubmit=${(e) => { e.preventDefault(); const name = edit.trim(); if (name) { update((s) => ({ ...s, name })); sync() } setEdit(null) }}>
        <input class="input" value=${edit} maxlength="24" aria-label="Имя или ник" onInput=${(e) => setEdit(cleanName(e.target.value))} />
        <p class="muted small">Имя или ник, без фамилии. Его видят друзья и группа.</p>
        <button class="btn wide" disabled=${!edit.trim()}>Сохранить</button></form><//>`}
    ${erase && html`<${Sheet} title="Удалить всё?" onClose=${() => setErase(false)}>
      <p>Сотрём имя, прогресс, результаты тестов, друзей и группы${HAS_SERVER ? ' на телефоне и на сервере' : ' на этом телефоне'}. Вернуть будет нельзя.</p>
      <button class="btn wide bad" disabled=${busy} onClick=${async () => { setBusy(true); try { await eraseAll() } catch { toast('Нет связи: на сервере данные ещё есть, попробуй позже'); setBusy(false); return } setBusy(false); setErase(false) }}>Удалить всё</button>
      <button class="btn wide quiet" onClick=${() => setErase(false)}>Оставить</button><//>`}
  </main>`
}
