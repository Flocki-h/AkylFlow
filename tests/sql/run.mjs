// Проверка базы на настоящем Postgres (PGlite): кто что видит и что может изменить.
// Запуск: npm install, потом npm run test:sql
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

const db = new PGlite()
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  -- как в Supabase: новые объекты в public по умолчанию открыты всем
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`)
const schema = readFileSync(new URL('../../supabase/schema.sql', import.meta.url), 'utf8')
await db.exec(schema)
await db.exec(schema) // повторный запуск не должен ничего ломать

let pass = 0
let fail = 0
const ok = (cond, name, extra = '') => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra) } }
const user = async () => (await db.query('insert into auth.users default values returning id')).rows[0].id
async function as(id, sql, args = [], role = 'authenticated') {
  await db.exec(`set role ${role}; set request.jwt.claim.sub = '${id ?? ''}'`)
  try { return (await db.query(sql, args)).rows } finally { await db.exec(`reset role; set request.jwt.claim.sub = ''`) }
}
const call = async (id, fn, ...args) => (await as(id, `select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')}) as r`, args))[0].r
const fails = async (promise) => { try { await promise; return null } catch (e) { return e.message } }

const day = '2027-01-18'
const profile = (name, extra = {}) => ({ name, xp: 50, streak: 2, longest: 4, lessons: 1, order: 0, active_days: ['2027-01-17', day], xp_by_day: { [day]: 50 }, state: { name, xp: 50 }, events: [], ...extra })
const lesson = (ref, right = 5) => ({ kind: 'lesson', ref, day, right, total: 6, seconds: 200, by: { compare: [right, 6] }, missed: ['cmp-1'] })
const test = (which, form, right) => ({ kind: 'test', ref: which, form, day, right, total: 30, seconds: 1500, by: { grammar: [3, 6] }, missed: ['A-01', 'A-02'] })

const [lead, aibek, bermet, chol, stranger] = await Promise.all([user(), user(), user(), user(), user()])

// ---------- вход и профиль ----------
ok(await fails(call(null, 'akyl_sync', profile('Никто'))), 'без входа нельзя')
ok(/permission denied/.test(await fails(as(aibek, `select public.akyl_sync('{}')`, [], 'anon'))), 'аноним без входа не вызывает функции')
const a1 = await call(aibek, 'akyl_sync', profile('Айбек', { events: [lesson('l1')] }))
ok(a1.me.invite.length === 10 && a1.me.restore.length === 20, 'коды выданы')
ok(!/[01OIL]/.test(a1.me.invite + a1.me.restore), 'в кодах нет похожих знаков')
ok(a1.people.length === 0 && a1.group === null, 'новый ученик никого не видит')
const a2 = await call(aibek, 'akyl_sync', profile('Айбек', { events: [lesson('l1', 6)] }))
ok(a2.me.invite === a1.me.invite, 'код не меняется при повторной отправке')
ok((await db.query(`select right_n from akyl.results where person_id = $1 and ref = 'l1'`, [aibek])).rows[0].right_n === 5, 'повторный урок не переписывает результат')
await call(aibek, 'akyl_sync', profile('Айбек', { events: [{ kind: 'feel', ref: 'l1', day, right: 0, total: 2 }] }))
await call(aibek, 'akyl_sync', profile('Айбек', { events: [{ kind: 'feel', ref: 'l1', day, right: 2, total: 2 }] }))
ok((await db.query(`select right_n from akyl.results where kind = 'feel'`)).rows[0].right_n === 2, 'оценку урока можно изменить')
await call(bermet, 'akyl_sync', profile('Бермет'))
await call(chol, 'akyl_sync', profile('Чолпон'))
await call(stranger, 'akyl_sync', profile('Чужой'))
await call(lead, 'akyl_sync', profile('Ведущий'))

// ---------- прямой доступ к таблицам закрыт ----------
for (const role of ['anon', 'authenticated']) {
  for (const t of ['people', 'friends', 'nudges', 'groups', 'members', 'results', 'tutor_use']) {
    ok(/permission denied/.test(await fails(as(aibek, `select * from akyl.${t}`, [], role))), `${role} не читает ${t}`)
  }
  ok(/permission denied/.test(await fails(as(aibek, `update akyl.people set xp = 999999`, [], role))), `${role} не меняет профили`)
  ok(/permission denied/.test(await fails(as(aibek, `select akyl.view('${bermet}')`, [], role))), `${role} не вызывает внутренние функции`)
  ok(/permission denied/.test(await fails(as(aibek, `select public.akyl_tutor_take('${aibek}', 5, 5)`, [], role))), `${role} не трогает счётчик ИИ`)
}

// ---------- мусор на входе ----------
const junk = await call(stranger, 'akyl_sync', {
  name: '  <b>Очень\nдлинное имя</b> которое не помещается никуда ', xp: 'много', streak: -5, longest: 99999999999, order: 7, active_days: ['вчера', day, day, 5], xp_by_day: { [day]: 'x', плохо: 1 },
  events: [{ kind: 'взлом', ref: 'x', day }, { kind: 'lesson', ref: 'l9', day: 'завтра', right: 5, total: 6 }, { kind: 'lesson', ref: 'l2', day, right: 50, total: 6, seconds: -1, by: 'x', missed: 'x' }], state: null,
})
const row = (await db.query('select * from akyl.people where id = $1', [stranger])).rows[0]
ok(junk.me && row.name.length <= 24 && !/[<>\n]/.test(row.name), 'имя очищено', row.name)
ok(row.xp === 0 && row.streak === 0 && row.active_days.length === 1 && row.xp_by_day[day] === 0, 'числа и дни очищены')
const jr = (await db.query('select * from akyl.results where person_id = $1', [stranger])).rows
ok(jr.length === 1 && jr[0].right_n === 6 && jr[0].seconds === 0, 'плохие результаты отброшены, верных не больше, чем всего')
ok(/Слишком много/.test(await fails(call(stranger, 'akyl_sync', profile('X', { state: { a: 'я'.repeat(150000) } })))), 'огромные данные отклонены')
await call(stranger, 'akyl_sync', profile('Чужой'))

// ---------- друзья ----------
const inviteB = (await call(bermet, 'akyl_sync', profile('Бермет'))).me.invite
ok(/не найдена/.test(await fails(call(aibek, 'akyl_add_friend', 'НЕТТАКОГО'))), 'неверная ссылка')
ok(/собственная/.test(await fails(call(aibek, 'akyl_add_friend', a1.me.invite))), 'сам себе не друг')
ok((await call(aibek, 'akyl_add_friend', inviteB.toLowerCase())).name === 'Бермет', 'дружба по ссылке, регистр не важен')
await call(aibek, 'akyl_add_friend', inviteB)
const friendsOf = async (id, nm) => (await call(id, 'akyl_sync', profile(nm))).people
ok((await friendsOf(aibek, 'Айбек')).map((x) => x.name).join() === 'Бермет', 'Айбек видит Бермет')
const seen = (await friendsOf(bermet, 'Бермет'))[0]
ok(seen.name === 'Айбек' && seen.friend && !seen.mate, 'и она его')
ok(!('restore' in seen) && !('invite' in seen) && !('state' in seen) && !('events' in seen), 'друг не видит кодов, тестов и ошибок')
ok((await friendsOf(stranger, 'Чужой')).length === 0, 'чужой никого не видит')
ok(await call(aibek, 'akyl_nudge', bermet) === true, 'напоминание ушло')
ok(await call(aibek, 'akyl_nudge', bermet) === false, 'второе за день не уходит')
ok((await call(bermet, 'akyl_sync', profile('Бермет'))).nudges.join() === 'Айбек', 'Бермет видит, кто напомнил')
ok(/не твой друг/.test(await fails(call(stranger, 'akyl_nudge', bermet))), 'чужой не может напоминать')
await call(bermet, 'akyl_remove_friend', aibek)
ok((await friendsOf(aibek, 'Айбек')).length === 0, 'дружбу можно убрать, у обоих')

// ---------- группа ----------
ok(/Назови группу/.test(await fails(call(lead, 'akyl_create_group', '  '))), 'группа без названия')
const g1 = await call(lead, 'akyl_create_group', '11 класс, первая')
const g2 = await call(lead, 'akyl_create_group', '11 класс, вторая')
ok(g1.code.length === 6 && g1.code !== g2.code, 'код группы')
ok(/не найдена/.test(await fails(call(aibek, 'akyl_join_group', 'AAAAAA'))), 'неверный код группы')
ok(/ведёшь/.test(await fails(call(lead, 'akyl_join_group', g1.code))), 'ведущий не ученик своей группы')
const j1 = await call(aibek, 'akyl_join_group', g1.code.toLowerCase())
const j2 = await call(bermet, 'akyl_join_group', g1.code)
const j3 = await call(chol, 'akyl_join_group', g2.code)
ok([j1, j2, j3].map((x) => x.me.order).join() === '0,1,0', 'формы теста чередуются по всем группам ведущего', [j1, j2, j3].map((x) => x.me.order).join())
ok(j2.group.title === '11 класс, первая' && j2.people.map((x) => x.name).join() === 'Айбек', 'в группе видно только своих')
ok(j3.people.length === 0, 'другая группа не видна')
await call(aibek, 'akyl_sync', profile('Айбек', { events: [test('before', 'A', 12), test('after', 'B', 18)] }))
await call(bermet, 'akyl_sync', profile('Бермет', { events: [test('before', 'B', 15)] }))
ok(!JSON.stringify((await call(bermet, 'akyl_sync', profile('Бермет'))).people).includes('A-01'), 'одногруппник не видит чужих ошибок')

// ---------- отчёт ----------
const rep = await call(lead, 'akyl_report')
ok(rep.length === 2 && rep[0].members.length === 2 && rep[1].members.length === 1, 'ведущий видит обе свои группы')
const tests = rep[0].members[0].events.filter((e) => e.kind === 'test')
ok(rep[0].members[0].name === 'Айбек' && tests.map((e) => e.right).join() === '12,18' && tests[0].form === 'A', 'в отчёте есть тесты')
ok((await call(aibek, 'akyl_report')).length === 0 && (await call(stranger, 'akyl_report')).length === 0, 'ученик и чужой отчёта не видят')
await call(stranger, 'akyl_kick', chol)
await call(stranger, 'akyl_delete_group', g2.code)
ok((await call(lead, 'akyl_report'))[1].members.length === 1, 'чужой не может убрать ученика или группу')
await call(lead, 'akyl_kick', chol)
ok((await call(lead, 'akyl_report'))[1].members.length === 0, 'ведущий может убрать')
await call(chol, 'akyl_join_group', g1.code)
await call(chol, 'akyl_join_group', g2.code)
const after = await call(lead, 'akyl_report')
ok(after[0].members.length === 2 && after[1].members.length === 1, 'ученик состоит только в одной группе')
await call(chol, 'akyl_leave_group')
ok((await call(lead, 'akyl_report'))[1].members.length === 0, 'из группы можно выйти')

// ---------- перенос на другой телефон ----------
const phone2 = await user()
await call(phone2, 'akyl_sync', profile('Айбек-2', { xp: 0 }))
ok(/не найден/.test(await fails(call(phone2, 'akyl_restore', 'НЕТ'))), 'неверный код переноса')
await call(aibek, 'akyl_sync', profile('Айбек', { xp: 777, state: { name: 'Айбек', xp: 777 }, restore: a1.me.restore }))
const moved = await call(phone2, 'akyl_restore', a1.me.restore)
ok(moved.state.xp === 777 && moved.group.title === '11 класс, первая', 'прогресс и группа переехали')
ok(moved.me.restore !== a1.me.restore, 'старый код больше не действует')
ok(/не найден/.test(await fails(call(stranger, 'akyl_restore', a1.me.restore))), 'старым кодом профиль не забрать')
ok((await call(aibek, 'akyl_sync', profile('Айбек', { restore: a1.me.restore }))).moved === true, 'старый телефон узнаёт, что прогресс переехал')
ok((await call(lead, 'akyl_report'))[0].members.filter((m) => m.name === 'Айбек')[0].events.filter((e) => e.kind === 'test').length === 2, 'результаты не потерялись')
ok(/твои группы/.test(await fails(call(lead, 'akyl_restore', moved.me.restore))), 'ведущий не сотрёт свои группы переносом')

// ---------- лимит ИИ ----------
const take = (id, a, b) => as(null, `select public.akyl_tutor_take('${id}', ${a}, ${b}) as r`, [], 'service_role').then((r) => r[0].r)
ok([await take(bermet, 2, 10), await take(bermet, 2, 10), await take(bermet, 2, 10)].join() === '1,2,-1', 'личный лимит')
ok(await take(chol, 5, 2) === -2, 'общий лимит')
await as(null, `select public.akyl_tutor_back('${bermet}')`, [], 'service_role')
ok(await take(bermet, 2, 10) === 2, 'неудачный ответ возвращается')
ok(await fails(take(await user(), 5, 5)), 'без профиля ИИ не отвечает')

// ---------- удаление ----------
await call(bermet, 'akyl_forget')
ok((await db.query(`select count(*)::int n from akyl.results where person_id = $1`, [bermet])).rows[0].n === 0, 'результаты удалены')
ok((await db.query(`select count(*)::int n from auth.users where id = $1`, [bermet])).rows[0].n === 0, 'учётная запись удалена')
ok(!(await call(lead, 'akyl_report'))[0].members.some((m) => m.name === 'Бермет'), 'из отчёта исчез')
await call(lead, 'akyl_forget')
ok((await db.query('select count(*)::int n from akyl.groups')).rows[0].n === 0, 'группы ведущего удалены вместе с ним')
ok((await db.query(`select count(*)::int n from akyl.people where id = $1`, [phone2])).rows[0].n === 1, 'ученики при этом остались')

console.log(`PASS ${pass}, FAIL ${fail}`)
process.exit(fail ? 1 : 0)
