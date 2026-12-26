import { html, useState } from '../../vendor/preact-htm.js'
import { dropPending, HAS_SERVER, link, pending, server } from '../store.js'
import { copyText, Flame, toast } from './kit.js'
import { cleanName } from './profile.js'

const telegramName = () => {
  try { return JSON.parse(new URLSearchParams(new URLSearchParams(location.hash.slice(1)).get('tgWebAppData')).get('user')).first_name ?? '' } catch { return '' }
}

/** Браузер внутри Telegram или Instagram хранит прогресс отдельно: завтра ученик откроет Chrome и увидит пустое приложение. */
const insideApp = () => /Telegram|Instagram|FBA[NV]/.test(navigator.userAgent) || 'TelegramWebview' in window || 'TelegramWebviewProxy' in window

export function Restore({ code, replace }) {
  const [busy, setBusy] = useState(false)
  return html`<main class="hello"><${Flame} size=${92} /><h1>Перенести прогресс сюда?</h1>
    <p class="muted">Серия, уроки, тесты и группа переедут на это устройство, на старом они перестанут сохраняться.${replace ? ' То, что ты успел сделать здесь, заменится.' : ''}</p>
    <button class="btn wide big" disabled=${busy} onClick=${async () => { setBusy(true); try { await server.restore(code) } catch (e) { toast(e.message); if (e.code === 'PT404') dropPending('r') } setBusy(false) }}>Перенести</button>
    <button class="link quiet-link" disabled=${busy} onClick=${() => dropPending('r')}>Не переносить</button></main>`
}
export function Onboarding({ onStart }) {
  const [name, setName] = useState(() => cleanName(telegramName()))
  const p = pending()
  const go = (e) => { e.preventDefault(); if (name.trim()) onStart(name.trim()) }
  return html`<main class="hello">
    <${Flame} size=${104} />
    <h1 class="logo">Akyl<span>Flow</span></h1>
    <p class="lead">Урок ОРТ на 6 минут каждый день. Огонёк, который держишь вместе с друзьями. Мини-тест до и после, чтобы увидеть рост в баллах.</p>
    ${p.g && HAS_SERVER && html`<p class="note fire"><span>Тебя позвали в группу. Участники увидят твоё имя, серию и XP, а ведущий ещё и результаты тестов.</span></p>`}
    ${p.f && !p.g && HAS_SERVER && html`<p class="note fire"><span>Друг зовёт держать общий огонёк. Он увидит твоё имя, серию и XP.</span></p>`}
    ${insideApp() && html`<div class="note"><div><p>Ссылка открылась внутри другого приложения. Открой её в Chrome или Safari, иначе прогресс может потеряться.</p>
      <button class="link" onClick=${() => copyText(p.g ? link('g', p.g) : p.f ? link('f', p.f) : location.origin + location.pathname, 'Скопировано, вставь в Chrome или Safari')}>Скопировать ссылку</button></div></div>`}
    <form onSubmit=${go}>
      <label for="name">Как тебя называть?</label>
      <input id="name" class="input" value=${name} maxlength="24" autocomplete="nickname" placeholder="Имя или ник" onInput=${(e) => setName(cleanName(e.target.value))} />
      <p class="muted small">Фамилия, телефон и почта не нужны.</p>
      <button class="btn wide big" disabled=${!name.trim()}>Зажечь огонёк</button>
    </form>
  </main>`
}
