// Одна задача на экране: используется в уроке, мини-тесте, разборе ошибок и проверке задач.
import { html, useEffect, useState } from '../../vendor/preact-htm.js'
import { PASSAGES } from '../content/index.js'
import { Rich } from '../text.js'
import { Icon } from './kit.js'

export function Passage({ id, open: startOpen = true }) {
  const [open, setOpen] = useState(startOpen)
  const p = PASSAGES[id]
  return html`<section class="passage">
    <button class="passage-head" onClick=${() => setOpen(!open)} aria-expanded=${open}>
      <${Icon} name="text" size=${20} /><b>${p.title}</b><span>${open ? 'Свернуть' : 'Показать текст'}</span>
    </button>
    ${open && html`<div class="passage-body">${p.parts.map((part) => html`
      ${part.name && html`<h4>${part.name}</h4>`}
      ${part.text.map((t) => html`<p>${t}</p>`)}`)}</div>`}
  </section>`
}

export function Question({ task }) {
  if (task.kind === 'compare') {
    return html`<div class="compare">
      ${task.given && html`<p class="given"><${Rich}>${task.given}<//></p>`}
      <div class="columns">
        <div><span>Колонка А</span><p><${Rich}>${task.a}<//></p></div>
        <div><span>Колонка Б</span><p><${Rich}>${task.b}<//></p></div>
      </div>
    </div>`
  }
  if (task.kind === 'analogy') return html`<div class="pair"><p>Найди пару с такой же связью</p><h2>${task.q}</h2></div>`
  const [ask, sentence] = task.q.split('\n')
  if (sentence) return html`<div><p class="ask">${ask}</p><h2 class="question"><${Rich}>${sentence}<//></h2></div>`
  return html`<h2 class="question"><${Rich}>${task.q}<//></h2>`
}

/**
 * order: в каком порядке показать ответы; tries: уже нажатые; reveal: показать верный;
 * chosen: выбранный ответ в мини-тесте (без проверки).
 */
export function Options({ task, order, tries = [], reveal = false, chosen, onPick, locked = false }) {
  useEffect(() => {
    if (locked) return
    const key = (e) => {
      const i = Number(e.key) - 1
      if (e.target.closest?.('input, textarea') || !(i >= 0 && i < order.length) || document.querySelector('.veil')) return
      onPick(order[i])
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [task.id, locked, order, onPick])
  return html`<div class=${`options${task.kind === 'compare' ? ' quad' : ''}`} role="group" aria-label="Варианты ответа">
    ${order.map((i) => {
      const wrong = tries.includes(i) && i !== task.answer
      const right = reveal && i === task.answer
      return html`<button key=${i} class=${`option${wrong ? ' wrong' : ''}${right ? ' right' : ''}${chosen === i ? ' chosen' : ''}`}
        aria-pressed=${chosen === undefined ? undefined : chosen === i} disabled=${locked || wrong} onClick=${() => onPick(i)}>
        <span><${Rich}>${task.options[i]}<//></span>${wrong && html`<${Icon} name="close" size=${20} />`}${right && html`<${Icon} name="check" size=${20} />`}
      </button>`
    })}
  </div>`
}
