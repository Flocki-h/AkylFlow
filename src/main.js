import { html, render, useEffect, useState } from '../vendor/preact-htm.js'
import { getTask, LESSONS } from './content/index.js'
import { dayKey } from './logic/days.js'
import { finishExam } from './logic/exam.js'
import { formFor } from './logic/plan.js'
import { finishSession, finishTest, rateLesson, reviewToday, trainIds } from './logic/progress.js'
import { startSession } from './logic/session.js'
import { DEMO, getState, HAS_SERVER, link, pending, sync, takeLink, update, usePending, useStore, useToday } from './store.js'
import { Check } from './ui/check.js'
import { Exam, ExamIntro, ExamResult } from './ui/exam.js'
import { Home } from './ui/home.js'
import { Icon, setSound, sound, toast, Toasts } from './ui/kit.js'
import { Lesson, LessonResult } from './ui/lesson.js'
import { Onboarding, Restore } from './ui/onboarding.js'
import { Friends, Group } from './ui/people.js'
import { Profile } from './ui/profile.js'
import { shareStreak } from './ui/share.js'

const TABS = [['home', 'home', 'Учёба', Home], ['friends', 'flame', 'Огоньки', Friends], ['group', 'people', 'Группа', Group], ['profile', 'person', 'Профиль', Profile]]
const checkRange = () => location.hash.match(/^#check(?:=(.*))?$/)

function App() {
  const { state, social } = useStore()
  const today = useToday()
  const [tab, setTab] = useState('home')
  const [view, setView] = useState(null) // { is: 'lesson' | 'result' | 'intro' | 'exam' | 'examResult', … }
  const [check, setCheck] = useState(checkRange())

  useEffect(() => {
    const f = () => { takeLink(); setCheck(checkRange()); if (getState().onboarded) usePending().then((said) => said.forEach(toast)) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  useEffect(() => { setSound(state.sound) }, [state.sound])
  useEffect(() => { scrollTo(0, 0) }, [tab])
  useEffect(() => {
    if (!state.onboarded || !HAS_SERVER) return
    usePending().then((said) => said.forEach(toast))
    const again = () => { if (!document.hidden) sync() }
    document.addEventListener('visibilitychange', again)
    const t = setInterval(again, 90000)
    return () => { document.removeEventListener('visibilitychange', again); clearInterval(t) }
  }, [state.onboarded])

  if (check) {
    const leave = () => { history.replaceState(history.state, '', location.pathname + location.search); setCheck(null) }
    return html`<${Check} range=${decodeURIComponent(check[1] ?? '')} onClose=${leave} />`
  }
  const moving = HAS_SERVER && pending().r
  if (moving && moving !== state.restore) return html`<${Restore} code=${moving} replace=${state.onboarded} />`
  if (!state.onboarded) {
    return html`<${Onboarding} onStart=${(name) => { update((s) => ({ ...s, name, onboarded: true, startedDay: dayKey() })); sound.streak() }} />`
  }

  const begin = (mode, ref, ids) => {
    const old = state.session
    if (old && (old.at || old.tries.length) && !confirm('Прошлое занятие не закончено. Бросить его и начать новое?')) return
    update((s) => ({ ...s, session: startSession({ mode, ref, tasks: ids.map(getTask), best: s.best }) }))
    setView({ is: 'lesson' })
  }
  const open = {
    lesson: (l) => (state.session?.ref === l.id && state.session.mode === 'lesson' ? setView({ is: 'lesson' }) : begin('lesson', l.id, l.tasks.map((t) => t.id))),
    resume: () => setView({ is: 'lesson' }),
    repeat: (l) => begin('train', l.id, l.tasks.map((t) => t.id)),
    review: () => begin('review', 'review', reviewToday(state, today)),
    train: () => begin('train', 'mix', trainIds(state, LESSONS)),
    exam: (which) => setView({ is: { running: 'exam', done: 'examResult' }[state.tests[which]?.status] ?? 'intro', which }),
  }
  const lessonDone = (session, seconds) => {
    const [next, result] = finishSession(getState(), session, { today: dayKey(), seconds, getTask })
    update(() => next)
    setView({ is: 'result', result })
    if (result.extended) sound.streak()
    sync()
  }
  const examDone = (exam) => {
    const done = finishExam(exam, getTask, dayKey())
    const [next, r] = finishTest(getState(), done, { today: dayKey() })
    update(() => next)
    setView({ is: 'examResult', which: exam.which })
    toast(`+${r.xp} XP и ${r.coins} монет за мини-тест`)
    sync()
  }
  const close = () => setView(null)
  const Screen = TABS.find((t) => t[0] === tab)[3]
  const me = state.invite ? link('f', state.invite) : location.origin + location.pathname
  return html`
    <div class="app" inert=${Boolean(view && view.is !== 'intro')}>
      ${DEMO && html`<p class="demo-bar">Демо: имена и числа выдуманы. <a href=${location.pathname}>Открыть настоящее приложение</a></p>`}
      <${Screen} state=${state} social=${social} today=${today} open=${open} />
      <nav class="tabs" aria-label="Разделы">${TABS.map(([id, icon, label]) => html`<button class=${tab === id ? 'on' : ''} aria-current=${tab === id ? 'page' : undefined} onClick=${() => setTab(id)}>
        <${Icon} name=${icon} size=${24} /><span>${label}</span>${id === 'friends' && social.nudges.length > 0 && !state.activeDays.includes(today) && html`<i class="dot" aria-label="есть напоминание" />`}</button>`)}</nav>
    </div>
    ${view?.is === 'lesson' && state.session && html`<${Lesson} onClose=${close} onDone=${lessonDone} />`}
    ${view?.is === 'result' && html`<${LessonResult} result=${view.result} onClose=${close} onShare=${() => shareStreak(getState(), me)} onRate=${(f) => { update((s) => rateLesson(s, view.result.ref, f)); sync() }} />`}
    ${view?.is === 'intro' && html`<${ExamIntro} which=${view.which} form=${formFor(state, view.which)} today=${today} onClose=${close} onStart=${() => setView({ is: 'exam', which: view.which })} />`}
    ${view?.is === 'exam' && html`<${Exam} which=${view.which} onClose=${close} onFinish=${examDone} />`}
    ${view?.is === 'examResult' && html`<${ExamResult} exam=${state.tests[view.which]} name=${state.name} before=${view.which === 'after' && state.tests.before?.status === 'done' ? state.tests.before : null} onClose=${close} />`}
  `
}

takeLink()
render(html`<${App} /><${Toasts} />`, document.getElementById('app'))
document.getElementById('boot')?.remove()
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('./sw.js').catch(() => {})
