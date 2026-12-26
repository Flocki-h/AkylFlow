"""Полный проход приложения в браузере: ученик, друг, ведущий группы, проверяющий, экран 320 px, без интернета.
Сначала запустить сервер: node tests/e2e/server.mjs 8124
Потом: python3 tests/e2e/run.py [папка для снимков]   (нужен пакет playwright и Chrome)"""
import asyncio, datetime as dt, os, re, sys
from playwright.async_api import async_playwright

U = 'http://127.0.0.1:8124/'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
START = dt.datetime(2027, 1, 18, 17, 0, tzinfo=dt.timezone(dt.timedelta(hours=6)))
ok, bad, errors = 0, [], []

def check(cond, name, extra=''):
    global ok
    if cond: ok += 1
    else: bad.append(name); print('FAIL', name, extra)

LESSON = """async () => { const m = await import('/src/content/index.js'); const s = JSON.parse(localStorage.getItem('akylflow.state')).session
  const i = s.queue[s.at]; const t = m.getTask(i.id); return { id: i.id, right: i.order.indexOf(t.answer), n: i.order.length, at: s.at, len: s.queue.length } }"""
EXAM = """async (w) => { const m = await import('/src/content/index.js'); const e = JSON.parse(localStorage.getItem('akylflow.state')).tests[w]
  const id = e.ids[e.at]; return { id, right: e.orders[id].indexOf(m.getTask(id).answer), n: e.orders[id].length, form: e.form, at: e.at } }"""
STATE = "() => JSON.parse(localStorage.getItem('akylflow.state'))"

pages = []
async def main():
    p = await async_playwright().start()
    if True:
        browser = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-proxy-server', '--no-sandbox'])
        async def phone(when=START, width=390, **kw):
            c = await browser.new_context(viewport={'width': width, 'height': 780}, locale='ru-RU', timezone_id='Asia/Bishkek', permissions=['clipboard-read', 'clipboard-write'], service_workers=kw.pop('sw', 'block'), **kw)
            pg = await c.new_page()
            pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
            pg.on('console', lambda m: errors.append(f'{m.type}: {m.text}') if m.type == 'error' and 'Failed to load resource' not in m.text else None)
            pg.on('request', lambda r: errors.append(f'чужой адрес: {r.url}') if not r.url.startswith((U, 'data:', 'blob:')) else None)
            if when: await pg.clock.install(time=when)
            pages.append(pg)
            return pg
        async def shot(pg, name):
            if SHOTS: await pg.screenshot(path=f'{SHOTS}/{name}.png')
        async def enter(pg, name, url=''):
            await pg.goto(U + url); await pg.fill('#name', name); await pg.click('text=Зажечь огонёк'); await pg.wait_for_selector('.hero')
        async def opt(pg, i): await pg.click(f'.option >> nth={i}')
        async def finish_lesson(pg, wrong=0):
            """Решает занятие до конца. Первые wrong задач: ошибка, потом верно."""
            while True:
                t = await pg.evaluate(LESSON)
                if wrong > 0: await opt(pg, (t['right'] + 1) % t['n']); wrong -= 1
                await opt(pg, t['right']); await pg.click('.verdict .btn.grow')
                if t['at'] + 1 == t['len'] and not await pg.query_selector('.options'): break
        async def do_exam(pg, which, correct):
            await pg.click('text=Начать мини-тест')
            for i in range(30):
                t = await pg.evaluate(EXAM, which)
                await opt(pg, t['right'] if i < correct else (t['right'] + 1) % t['n'])
                await pg.click('.full-foot .btn.grow')
            await pg.click('.sheet >> text=Завершить >> nth=-1'); await pg.wait_for_selector('.big-score')
            return t['form']
        async def text(pg, sel): return re.sub(r'\s+', ' ', await pg.inner_text(sel))

        # ---------- первый урок ----------
        a = await phone(); await enter(a, 'Айбек')
        check('Зажги огонёк' in await text(a, '.hero'), 'новый ученик видит приглашение')
        await a.click('text=Начать урок'); check(await a.is_visible('.trick'), 'урок начинается с приёма')
        await a.click('text=К задачам')
        t = await a.evaluate(LESSON)
        await opt(a, (t['right'] + 1) % 4); check(await a.is_visible('.hint'), 'после первой ошибки подсказка')
        await a.click('text=Спросить ИИ-тьютора'); await a.click('text=С чего начать?'); await a.wait_for_selector('.msg.assistant:not(.wait)')
        check('Наводящий вопрос' in await text(a, '.chat'), 'тьютор отвечает'); await shot(a, 'tutor')
        await a.go_back(); check(not await a.query_selector('.sheet') and await a.is_visible('.hint'), 'кнопка «назад» закрывает чат, а не урок')
        await opt(a, (t['right'] + 2) % 4)
        check(await a.is_visible('.verdict.shown') and await a.is_visible('.option.right'), 'после второй ошибки разбор и верный ответ'); await shot(a, 'shown')
        await a.click('.verdict .btn.grow')
        await opt(a, (await a.evaluate(LESSON))['right']); check('+10 XP' in await text(a, '.verdict'), 'верно с первого раза: 10 XP')
        await a.reload(); await a.wait_for_selector('.hero')
        check('Остановился на задаче 2 из 7' in await text(a, '.today'), 'урок сохранился после перезагрузки', await text(a, '.today'))
        await a.click('text=Продолжить'); await a.click('.verdict .btn.grow')
        await finish_lesson(a)
        check('Огонёк зажжён' in await text(a, '.result') and '5 из 6' in await text(a, '.result'), 'итог урока', await text(a, '.result')); await shot(a, 'result')
        s = await a.evaluate(STATE)
        check(s['xp'] == 60 and s['coins'] == 10 and s['streak'] == 1 and list(s['review']) == [t['id']], 'очки, монеты, серия, повторение', str((s['xp'], s['coins'], s['streak'])))
        await a.click('text=В самый раз'); await a.click('text=Продолжить')
        check(await a.is_visible('.hero.lit') and 'откроется 19 января' in await text(a, '.trail'), 'огонёк горит, второй урок завтра')
        check('Потренироваться' in await text(a, '.today'), 'после урока дня есть чем заняться')
        await a.click('.chest'); check(await a.is_visible('.reward'), 'сундук открылся'); await a.click('text=Забрать')
        check(not await a.is_enabled('.chest'), 'второй сундук в тот же день закрыт')
        await a.click('[aria-label^="Урок 1."]'); check('Пройти ещё раз' in await text(a, '.sheet'), 'пройденный урок показывает приём')
        await a.click('text=Пройти ещё раз'); await finish_lesson(a)
        check((await a.evaluate(STATE))['xp'] in (60, 65), 'повтор урока не накручивает очки', str((await a.evaluate(STATE))['xp'])); await a.click('text=Продолжить')

        # ---------- мини-тест до ----------
        await a.click('text=Мини-тест: точка старта'); await a.click('text=Начать мини-тест')
        for i in range(3): await opt(a, (await a.evaluate(EXAM, 'before'))['right']); await a.click('.full-foot .btn.grow')
        await a.clock.run_for(20000); await shot(a, 'exam')
        left = await text(a, '.timer'); await a.click('[aria-label^="Выйти"]')
        await a.clock.fast_forward('03:00:00'); await a.click('text=Продолжить мини-тест')
        check(left[:3] == (await text(a, '.timer'))[:3] == '42:', 'пока тест закрыт, время стоит', left)
        await a.click('.map-btn'); check(await a.locator('.map .full-dot').count() == 3, 'в карте вопросов видны ответы'); await shot(a, 'map')
        await a.click('.map button >> nth=0')
        for i in range(29): await a.click('.full-foot .btn.grow')
        await a.click('text=Завершить'); check('Без ответа 27' in await text(a, '.sheet'), 'перед концом напоминает о пропусках')
        await a.click('.sheet >> text=К вопросам без ответа')
        for i in range(27):
            q = await a.evaluate(EXAM, 'before'); await opt(a, q['right'] if i < 9 else (q['right'] + 1) % q['n']); await a.click('.full-foot .btn.grow')
        await a.click('.sheet >> text=Завершить >> nth=-1'); await a.wait_for_selector('.big-score')
        check('12 из 30' in await text(a, '.big-score'), 'балл первого теста', await text(a, '.big-score')); await shot(a, 'exam-result')
        await a.click('text=Разобрать ошибки: 18'); check(await a.locator('.mistake').count() == 18, 'разбор всех ошибок')
        await a.go_back(); first_form = q['form']

        # ---------- следующие дни ----------
        await a.clock.fast_forward('21:00:00'); await a.clock.run_for(21000)
        check('Погаснет через' in await text(a, '.hero') and 'Урок 2 из 15' in await text(a, '.today'), 'назавтра открыт второй урок', await text(a, '.today'))
        check('Повторить ошибки' in await text(a, '.screen'), 'ошибки пришли на повторение')
        await a.click('text=Повторить ошибки'); await finish_lesson(a)
        check(await a.is_visible('.result') and (await a.evaluate(STATE))['streak'] == 2, 'повторение тоже держит огонёк'); await a.click('text=Продолжить')
        for day in range(12): await a.clock.fast_forward('24:00:00')
        await a.clock.run_for(21000)
        check('Итоговый мини-тест' in await text(a, '.today'), 'на 14-й день открылся второй тест', await text(a, '.today'))
        await a.click('text=Пройти мини-тест'); second_form = await do_exam(a, 'after', 17)
        r = await text(a, '.full-body')
        check('17 из 30' in r and 'было 12, +5' in r and 'Ты вырос' in r, 'второй тест показывает рост', r[:90]); await shot(a, 'growth')
        check({first_form, second_form} == {'A', 'B'}, 'формы тестов разные'); await a.click('[aria-label="Закрыть"]')

        # ---------- группа: ведущий и ученики ----------
        lead = await phone(); await enter(lead, 'Ведущий'); await lead.click('nav >> text=Группа')
        await lead.click('text=Я веду группу'); await lead.fill('[aria-label="Название группы"]', '11 класс'); await lead.click('text=Создать >> nth=-1')
        await lead.wait_for_selector('.own'); code = re.search(r'Код (\w{6})', await text(lead, '.own')).group(1)
        pupils = []
        for i, name in enumerate(['Бермет', 'Чолпон']):
            b = await phone(); await b.goto(U + '#g=' + code)
            check('позвали в группу' in await text(b, '.hello'), 'ссылка группы объясняет, что увидят другие')
            await b.fill('#name', name); await b.click('text=Зажечь огонёк'); await b.wait_for_selector('.toast')
            check('11 класс' in await text(b, '.toast'), f'{name} в группе')
            check('Начни с мини-теста' in await text(b, '.today'), 'в группе первым идёт мини-тест')
            await b.click('text=Пройти мини-тест'); pupils.append((b, await do_exam(b, 'before', 10 + i * 5))); await b.click('[aria-label="Закрыть"]')
        check([f for _, f in pupils] == ['A', 'B'], 'формы чередуются между учениками', str([f for _, f in pupils]))
        b, c = pupils[0][0], pupils[1][0]
        await b.wait_for_timeout(300); await c.click('nav >> text=Группа'); await c.wait_for_selector('.board li >> nth=1')
        check('Бермет' in await text(c, '.board') and 'Чолпон (ты)' in await text(c, '.board'), 'таблица группы'); await shot(c, 'group')
        await lead.click('nav >> text=Профиль'); await lead.click('nav >> text=Группа'); await lead.wait_for_selector('.own:has-text("2 ученика")')
        await lead.click('text=Открыть отчёт'); await lead.wait_for_selector('.pupils'); rep = await text(lead, '.sheet')
        check('2 из 2' in rep and '12,5 2 чел.' in rep, 'отчёт: кто занимался и средний балл', rep[:200]); await shot(lead, 'report')
        check('ещё никто не сдал оба' in rep, 'прирост не выдумывается')
        await lead.click('text=Напомнить тем, кто молчит'); check('позанимались все' in await lead.evaluate('navigator.clipboard.readText()'), 'напоминание в буфере')
        await lead.go_back()

        # ---------- друзья ----------
        await b.click('nav >> text=Огоньки'); await b.wait_for_selector('.friend')
        check('Чолпон' in await text(b, '.friend') and 'Сегодня занимались оба' in await text(b, '.friend'), 'одногруппник виден в огоньках')
        await b.click('[aria-label="Скопировать ссылку"]'); friend_link = await b.evaluate('navigator.clipboard.readText()')
        d = await phone(); await d.goto(friend_link); check('Друг зовёт' in await text(d, '.hello'), 'ссылка друга')
        await d.fill('#name', 'Данияр'); await d.click('text=Зажечь огонёк'); await d.wait_for_selector('.toast')
        await d.click('nav >> text=Огоньки'); await d.wait_for_selector('.friend')
        check('Бермет ждёт' in await text(d, '.friend') and await d.locator('.friend').count() == 1, 'видит только друга, а не всю группу'); await shot(d, 'friends')
        await b.click('nav >> text=Учёба'); await b.click('nav >> text=Огоньки'); await b.wait_for_selector('text=Данияр')
        await b.click('.friend:has-text("Данияр") >> text=Напомнить'); await b.wait_for_selector('text=Напоминание отправлено')
        await d.click('nav >> text=Профиль'); await d.click('nav >> text=Огоньки'); await d.click('nav >> text=Учёба'); await d.wait_for_selector('.note.fire')
        check('Бермет напоминает' in await text(d, '.note.fire'), 'напоминание дошло')

        # ---------- перенос на другой телефон ----------
        await b.click('nav >> text=Профиль'); await b.click('text=Перенести на другой телефон'); move = await b.evaluate('navigator.clipboard.readText()')
        b2 = await phone(); await b2.goto(move); await b2.click('text=Перенести >> nth=-1'); await b2.wait_for_selector('.hero')
        s2 = await b2.evaluate(STATE)
        check(s2['name'] == 'Бермет' and s2['tests']['before']['right'] == 10 and s2['group']['title'] == '11 класс', 'прогресс переехал')
        await b.reload(); await b.click('nav >> text=Профиль'); await b.wait_for_selector('text=перенесли на другое устройство'); check(True, 'старый телефон узнал о переносе')
        # обратно, на телефон, где уже есть прогресс
        await b2.click('nav >> text=Профиль'); await b2.click('text=Перенести на другой телефон'); back = await b2.evaluate('navigator.clipboard.readText()')
        check(back != move, 'после переноса ссылка новая')
        await b.goto(U + '#r=НЕТТАКОГО'); await b.goto(U + '#r=ABCDEFGH23'); await b.wait_for_selector('text=Перенести прогресс сюда?'); check('заменится' in await text(b, '.hello'), 'предупреждает о замене')
        await b.click('text=Перенести >> nth=-1'); await b.wait_for_selector('.toast'); check('не найден' in await text(b, '.toast'), 'неверная ссылка переноса ничего не ломает')
        await b.wait_for_selector('.screen'); await b.goto(back); await b.wait_for_selector('text=Перенести прогресс сюда?'); await b.click('.hello .btn'); await b.wait_for_selector('.screen')
        s3 = await b.evaluate(STATE); check(s3['name'] == 'Бермет' and not s3.get('moved') and s3['tests']['before']['right'] == 10, 'прогресс вернулся')

        # ---------- удаление ----------
        await c.click('nav >> text=Профиль'); await c.click('text=Удалить мои данные'); await c.click('.sheet >> text=Удалить всё >> nth=-1'); await c.wait_for_selector('.hello')
        await lead.click('text=Открыть отчёт'); await lead.wait_for_selector('.pupils'); check('Чолпон' not in await text(lead, '.pupils') and 'Бермет' in await text(lead, '.pupils'), 'удалённый ученик исчез из отчёта')

        # ---------- проверка задач ----------
        k = await phone(); await k.goto(U + '#check=mat-6,cmp-1,B-12'); await k.wait_for_selector('.options')
        check('Разбор' not in await text(k, '.full-body'), 'ключ скрыт до ответа')
        for i in range(3):
            await k.click('.option >> nth=0'); await k.click('.seg >> text=Спорно'); await k.fill('textarea', f'замечание {i}'); await k.click('.full-foot .btn.grow')
        await k.fill('#who', 'Нурель'); await k.click('text=Скопировать итог'); out = await k.evaluate('navigator.clipboard.readText()')
        check('Нурель: 3 из 3' in out and 'mat-6' in out and 'замечание 2' in out and '#check=' in out, 'итог проверки', out)

        # ---------- ссылка открыта внутри Telegram ----------
        g = await phone(user_agent='Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 Telegram-Android/11.4'); await g.goto(U + '#g=' + code)
        await g.click('text=Скопировать ссылку'); check(await g.evaluate('navigator.clipboard.readText()') == U + '#g=' + code, 'из Telegram можно скопировать ссылку группы'); await shot(g, 'telegram')

        # ---------- узкий экран: ничего не вылезает ----------
        for width in (320, 360):
            n = await phone(when=None, width=width); await n.goto(U + '?demo'); await n.wait_for_selector('.hero')
            wide = "() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('.app *, .full *, .sheet *')].filter((e) => !e.closest('svg, .scroll, .sparks') && e.getBoundingClientRect().right > w + 1).slice(0, 3).map((e) => e.className + ': ' + e.innerText?.slice(0, 40)) }"
            for tab in ['Учёба', 'Огоньки', 'Группа', 'Профиль']:
                await n.click(f'nav >> text={tab}'); await n.wait_for_timeout(60); over = await n.evaluate(wide); check(not over, f'{width}px: {tab}', str(over))
            await n.click('nav >> text=Группа'); await n.click('text=Открыть отчёт'); await n.wait_for_selector('.pupils'); over = await n.evaluate(wide); check(not over, f'{width}px: отчёт', str(over))
            await n.goto(U + '#check'); await n.wait_for_selector('.options')
            for i in range(150):
                over = await n.evaluate(wide)
                if over: check(False, f'{width}px: задача {i + 1}', str(over))
                if i < 149: await n.click('.full-foot .btn.grow')
            check(True, f'{width}px: все 150 задач')

        # ---------- без интернета ----------
        o = await phone(when=None, sw='allow'); await enter(o, 'Офлайн'); await o.evaluate('navigator.serviceWorker.ready'); await o.reload(); await o.wait_for_selector('.hero')
        await o.context.set_offline(True); await o.reload(); await o.wait_for_selector('.hero')
        await o.click('text=Начать урок'); await o.click('text=К задачам'); await finish_lesson(o)
        check('Огонёк зажжён' in await text(o, '.result'), 'урок проходится без интернета'); await o.click('text=Продолжить')
        check(len((await o.evaluate(STATE))['outbox']) == 1, 'результат ждёт связи')
        await o.wait_for_timeout(300); await o.context.set_offline(False); await o.reload(); 
        for _ in range(40):
            if not (await o.evaluate(STATE))['outbox']: break
            await o.wait_for_timeout(250)
        check(not (await o.evaluate(STATE))['outbox'], 'и уходит, когда она появилась')
        await browser.close()
    offline = [e for e in errors if 'ERR_INTERNET_DISCONNECTED' not in e]
    check(not offline, 'в консоли чисто, чужих адресов нет', str(offline[:5]))
    print(f'PASS {ok}, FAIL {len(bad)}')
    sys.exit(1 if bad else 0)

async def guarded():
    try: await main()
    except Exception as e:
        print(f'СТОП после {ok} проверок: {str(e)[:300]}')
        if SHOTS:
            for i, pg in enumerate(pages):
                try: await pg.screenshot(path=f'{SHOTS}/stop-{i}.png', timeout=3000)
                except Exception: pass
        import traceback; print([f'{f.lineno}: {f.line}' for f in traceback.extract_tb(e.__traceback__) if 'run.py' in f.filename][-2:])
        raise SystemExit(1)

asyncio.run(guarded())
