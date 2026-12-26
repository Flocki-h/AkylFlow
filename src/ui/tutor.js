// Разговор с ИИ-тьютором по одной задаче.
import { html, useEffect, useRef, useState } from '../../vendor/preact-htm.js'
import { askTutor, tutorReady } from '../store.js'
import { Icon, Sheet } from './kit.js'

export function useTutor() {
  const [ready, set] = useState(false)
  useEffect(() => { tutorReady().then(set) }, [])
  return ready
}
export function TutorChat({ task, picked, revealed, onClose }) {
  const [list, setList] = useState([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const end = useRef()
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [list, busy])
  const quick = revealed ? ['Объясни проще', 'Почему мой ответ неверный?', 'Как не ошибиться в следующий раз?'] : ['С чего начать?', 'Не понимаю условие', 'Почему мой ответ неверный?']
  const send = async (raw) => {
    const content = raw.trim()
    if (!content || busy) return
    const next = [...list, { role: 'user', content }]
    setList(next)
    setText('')
    setError('')
    setBusy(true)
    try {
      const r = await askTutor({ task: task.id, picked, revealed, messages: next })
      setList([...next, { role: 'assistant', content: r.reply }])
    } catch (e) {
      setError(e.message)
      setList(list)
      setText(content)
    }
    setBusy(false)
  }
  return html`<${Sheet} title="ИИ-тьютор" onClose=${onClose}>
    <div class="chat" aria-live="polite">
      ${!list.length && html`<p class="muted">Это программа, а не человек, и она может ошибаться. ${revealed ? 'Спроси, что осталось непонятным в разборе.' : 'Ответ она не скажет, но поможет сделать следующий шаг.'}</p>`}
      ${list.map((m) => html`<p class=${`msg ${m.role}`}>${m.content}</p>`)}
      ${busy && html`<p class="msg assistant wait"><i /><i /><i /></p>`}
      ${error && html`<p class="warn">${error}</p>`}
      <div ref=${end} />
    </div>
    ${!list.length && !busy && html`<div class="quick">${quick.map((q) => html`<button class="chip" onClick=${() => send(q)}>${q}</button>`)}</div>`}
    <form class="chat-form" onSubmit=${(e) => { e.preventDefault(); send(text) }}>
      <input class="input" value=${text} maxlength="300" placeholder="Твой вопрос по этой задаче" aria-label="Твой вопрос по этой задаче" onInput=${(e) => setText(e.target.value)} />
      <button class="btn small" disabled=${busy || !text.trim()} aria-label="Отправить"><${Icon} name="next" /></button>
    </form>
  <//>`
}
