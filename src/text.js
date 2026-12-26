// Разметка задач → HTML: [[3/7]] дробь, x^{2} степень, log_{2} индекс, √{50} корень.
import { html } from '../vendor/preact-htm.js'

const close = (s, from) => {
  let depth = 1
  for (let i = from; i < s.length; i++) {
    if (s[i] === '{') depth++
    else if (s[i] === '}' && --depth === 0) return i
  }
  return s.length
}
/** Делит «числитель/знаменатель» по последней черте вне фигурных скобок. */
const splitFraction = (s) => {
  let depth = 0
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i] === '}') depth++
    else if (s[i] === '{') depth--
    else if (s[i] === '/' && depth === 0) return [s.slice(0, i), s.slice(i + 1)]
  }
  return [s, '']
}

export function parse(s) {
  const out = []
  let plain = ''
  const flush = () => { if (plain) { out.push(plain); plain = '' } }
  for (let i = 0; i < s.length;) {
    if (s.startsWith('[[', i)) {
      const end = s.indexOf(']]', i)
      flush()
      const [top, bottom] = splitFraction(s.slice(i + 2, end))
      out.push({ t: 'frac', top: parse(top), bottom: parse(bottom), label: `${plainText(top)}/${plainText(bottom)}` })
      i = end + 2
    } else if (/[\^_√]/.test(s[i]) && s[i + 1] === '{') {
      const end = close(s, i + 2)
      flush()
      out.push({ t: { '^': 'sup', _: 'sub', '√': 'root' }[s[i]], body: parse(s.slice(i + 2, end)) })
      i = end + 1
    } else if (s[i] === '\n') { flush(); out.push({ t: 'br' }); i++ } else plain += s[i++]
  }
  flush()
  return out
}

/** Тот же текст без разметки: для ИИ-тьютора, чтения с экрана и копирования. */
export const plainText = (s) => String(s ?? '')
  .replace(/\[\[(.+?)\]\]/g, (_, f) => { const [a, b] = splitFraction(f); return b.length + a.length > 4 ? `(${a})/(${b})` : `${a}/${b}` })
  .replace(/√\{([^}]*)\}/g, (_, x) => (/^\d+$/.test(x) ? `√${x}` : `√(${x})`))
  .replace(/\^\{([^}]*)\}/g, (_, x) => (/^\w$/.test(x) ? `^${x}` : `^(${x})`))
  .replace(/_\{([^}]*)\}/g, '_$1')

const view = (nodes) => nodes.map((n) => {
  if (typeof n === 'string') return n
  if (n.t === 'br') return html`<br />`
  if (n.t === 'sup') return html`<sup>${view(n.body)}</sup>`
  if (n.t === 'sub') return html`<sub>${view(n.body)}</sub>`
  if (n.t === 'root') return html`<span class="root"><svg viewBox="0 0 11 20" preserveAspectRatio="none" aria-label="корень из"><path d="M0 12.500 2.600 11.200 6 18.500 10.700 .9" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round" /></svg><span>${view(n.body)}</span></span>`
  return html`<span class="frac" role="img" aria-label=${n.label}><span>${view(n.top)}</span><span>${view(n.bottom)}</span></span>`
})
export const Rich = ({ children }) => html`${view(parse(String(children ?? '')))}`
