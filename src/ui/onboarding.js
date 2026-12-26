import { html, useState } from '../../vendor/preact-htm.js'
import { HAS_SERVER, pending, server } from '../store.js'
import { Flame, toast } from './kit.js'
import { cleanName } from './profile.js'

const telegramName = () => {
  try { return JSON.parse(new URLSearchParams(new URLSearchParams(location.hash.slice(1)).get('tgWebAppData')).get('user')).first_name ?? '' } catch { return '' }
}
export function Onboarding({ onStart }) {
  const [name, setName] = useState(() => cleanName(telegramName()))
  const [busy, setBusy] = useState(false)
  const p = pending()
  if (p.r && HAS_SERVER) {
    return html`<main class="hello"><${Flame} size=${92} /><h1>Перенести прогресс сюда?</h1>
      <p class="muted">Серия, уроки, тесты и группа переедут на это устройство. На старом они перестанут сохраняться.</p>
      <button class="btn wide big" disabled=${busy} onClick=${async () => { setBusy(true); try { await server.restore(p.r) } catch (e) { toast(e.message) } setBusy(false) }}>Перенести</button></main>`
  }
  const go = (e) => { e.preventDefault(); if (name.trim()) onStart(name.trim()) }
  return html`<main class="hello">
    <${Flame} size=${104} />
    <h1 class="logo">Akyl<span>Flow</span></h1>
    <p class="lead">Урок ОРТ на 6 минут каждый день. Огонёк, который держишь вместе с друзьями. Мини-тест до и после, чтобы увидеть рост в баллах.</p>
    ${p.g && HAS_SERVER && html`<p class="note fire"><span>Тебя позвали в группу. Участники увидят твоё имя, серию и XP, а ведущий ещё и результаты тестов.</span></p>`}
    ${p.f && !p.g && HAS_SERVER && html`<p class="note fire"><span>Друг зовёт держать общий огонёк. Он увидит твоё имя, серию и XP.</span></p>`}
    <form onSubmit=${go}>
      <label for="name">Как тебя называть?</label>
      <input id="name" class="input" value=${name} maxlength="24" autocomplete="nickname" placeholder="Имя или ник" onInput=${(e) => setName(cleanName(e.target.value))} />
      <p class="muted small">Фамилия, телефон и почта не нужны.</p>
      <button class="btn wide big" disabled=${!name.trim()}>Зажечь огонёк</button>
    </form>
  </main>`
}
