-- AkylFlow: база для групп, друзей, отчёта и лимитов ИИ-тьютора.
-- Supabase → SQL Editor → New query → вставить весь файл → Run. Запускать повторно безопасно.
--
-- Как устроена защита: таблицы лежат в отдельной схеме akyl, которой нет в API. Браузер не может
-- прочитать или изменить ни одной строки напрямую, он только вызывает функции public.akyl_*.
-- Каждая функция сама узнаёт, кто спрашивает (auth.uid()), и отдаёт только то, что ему положено.
-- Коды ошибок PT400, PT403, PT404, PT409 превращаются в такие же ответы HTTP, текст видит ученик.

begin;

create schema if not exists akyl;
revoke all on schema akyl from public, anon, authenticated;

create table if not exists akyl.people (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 24),
  invite      text not null unique,             -- код ссылки для друзей
  restore     text not null unique,             -- код переноса на другой телефон, знает только хозяин
  form_order  smallint not null default 0 check (form_order in (0, 1)), -- с какой формы мини-теста начинает
  xp          int not null default 0,
  streak      int not null default 0,
  longest     int not null default 0,
  lessons     int not null default 0,
  active_days text[] not null default '{}',
  xp_by_day   jsonb not null default '{}',
  state       jsonb,                            -- копия прогресса для переноса
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists akyl.friends (
  a uuid not null references akyl.people (id) on update cascade on delete cascade,
  b uuid not null references akyl.people (id) on update cascade on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a <> b)
);
create table if not exists akyl.nudges (
  from_id uuid not null references akyl.people (id) on update cascade on delete cascade,
  to_id   uuid not null references akyl.people (id) on update cascade on delete cascade,
  day     date not null,
  primary key (from_id, to_id, day)             -- не больше одного напоминания другу в день
);
create index if not exists nudges_to on akyl.nudges (to_id, day);
create table if not exists akyl.groups (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  title      text not null check (char_length(title) between 1 and 40),
  owner      uuid not null references akyl.people (id) on update cascade on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists groups_owner on akyl.groups (owner);
create table if not exists akyl.members (
  person_id uuid primary key references akyl.people (id) on update cascade on delete cascade, -- ученик в одной группе
  group_id  uuid not null references akyl.groups (id) on delete cascade,
  joined    date not null default (now() at time zone 'Asia/Bishkek')::date
);
create index if not exists members_group on akyl.members (group_id);
create table if not exists akyl.results (
  person_id  uuid not null references akyl.people (id) on update cascade on delete cascade,
  kind       text not null check (kind in ('lesson', 'test', 'review', 'feel')),
  ref        text not null check (char_length(ref) between 1 and 40),
  day        text not null,
  right_n    int not null check (right_n between 0 and 100),
  total_n    int not null check (total_n between 1 and 100 and right_n <= total_n),
  seconds    int not null check (seconds between 0 and 86400),
  form       text check (form in ('A', 'B')),
  by_kind    jsonb not null default '{}',
  missed     text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (person_id, kind, ref)            -- урок и тест засчитываются один раз
);
create table if not exists akyl.tutor_use (
  person_id uuid not null references akyl.people (id) on update cascade on delete cascade,
  day       date not null,
  n         int not null default 0,
  primary key (person_id, day)
);

alter table akyl.people    enable row level security;
alter table akyl.friends   enable row level security;
alter table akyl.nudges    enable row level security;
alter table akyl.groups    enable row level security;
alter table akyl.members   enable row level security;
alter table akyl.results   enable row level security;
alter table akyl.tutor_use enable row level security;
revoke all on all tables in schema akyl from public, anon, authenticated;

-- ---------- помощники ----------
create or replace function akyl.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Bishkek')::date $$;

create or replace function akyl.me() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Нужен вход' using errcode = '28000'; end if;
  return auth.uid();
end $$;

/* Случайный код без похожих знаков (0 и O, 1, I и L). */
create or replace function akyl.code(n int) returns text
language plpgsql volatile set search_path = '' as $$
declare
  abc constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  raw bytea := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex');
  res text := '';
  i int := 0;
begin
  while length(res) < n loop
    if i % 16 not in (6, 8) then -- в этих байтах uuid часть битов постоянная
      res := res || substr(abc, get_byte(raw, i) % 31 + 1, 1);
    end if;
    i := i + 1;
  end loop;
  return res;
end $$;

create or replace function akyl.clean(t text, n int) returns text
language sql immutable set search_path = '' as $$
  select nullif(left(btrim(regexp_replace(coalesce(t, ''), '[[:cntrl:]<>\s]+', ' ', 'g')), n), '')
$$;
create or replace function akyl.int_in(t text, lo int, hi int) returns int
language sql immutable set search_path = '' as $$
  select case when t ~ '^-?[0-9]{1,8}$' then greatest(lo, least(hi, t::int)) else lo end
$$;
create or replace function akyl.is_day(t text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(t ~ '^20[0-9]{2}-[01][0-9]-[0-3][0-9]$', false) $$;

create or replace function akyl.must_exist(u uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from akyl.people where id = u) then
    raise exception 'Сначала сохрани имя' using errcode = 'PT404';
  end if;
end $$;

create or replace function akyl.knows(a_id uuid, b_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from akyl.friends where a = a_id and b = b_id)
      or exists (select 1 from akyl.members x join akyl.members y on y.group_id = x.group_id where x.person_id = a_id and y.person_id = b_id)
$$;

/* Всё, что ученик видит о себе и своих. Чужих тестов и ошибок здесь нет. */
create or replace function akyl.view(u uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'me', (select jsonb_build_object('id', p.id, 'invite', p.invite, 'restore', p.restore, 'order', p.form_order) from akyl.people p where p.id = u),
    'group', (select jsonb_build_object('title', g.title, 'code', g.code) from akyl.members m join akyl.groups g on g.id = m.group_id where m.person_id = u),
    'owns', coalesce((select jsonb_agg(jsonb_build_object('title', g.title, 'code', g.code, 'size', (select count(*) from akyl.members m where m.group_id = g.id)) order by g.created_at)
                      from akyl.groups g where g.owner = u), '[]'),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'streak', p.streak, 'lessons', p.lessons,
        'active_days', p.active_days, 'xp_by_day', p.xp_by_day,
        'friend', exists (select 1 from akyl.friends f where f.a = u and f.b = p.id),
        'mate', exists (select 1 from akyl.members x join akyl.members y on y.group_id = x.group_id where x.person_id = u and y.person_id = p.id),
        'nudged', exists (select 1 from akyl.nudges n where n.from_id = u and n.to_id = p.id and n.day = akyl.today())
      ) order by p.name)
      from akyl.people p where p.id <> u and akyl.knows(u, p.id)), '[]'),
    'nudges', coalesce((select jsonb_agg(p.name order by p.name) from akyl.nudges n join akyl.people p on p.id = n.from_id where n.to_id = u and n.day = akyl.today()), '[]')
  )
$$;

-- ---------- функции для браузера ----------

/* Сохраняет прогресс и новые результаты, возвращает друзей и группу. */
create or replace function public.akyl_sync(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := akyl.me();
  e jsonb;
  nm text := coalesce(akyl.clean(p->>'name', 24), 'Без имени');
  days text[];
  xpd jsonb;
begin
  if octet_length(p::text) > 200000 then raise exception 'Слишком много данных' using errcode = 'PT400'; end if;
  -- Профиля нет, а код переноса на телефоне есть: прогресс забрали на другое устройство.
  if coalesce(p->>'restore', '') <> '' and not exists (select 1 from akyl.people where id = u) then
    return jsonb_build_object('moved', true);
  end if;

  select coalesce(array_agg(d order by d), '{}') into days from (
    select distinct d from jsonb_array_elements_text(case when jsonb_typeof(p->'active_days') = 'array' then p->'active_days' else '[]' end) d
    where akyl.is_day(d) order by d desc limit 90
  ) x;
  select coalesce(jsonb_object_agg(k, akyl.int_in(v, 0, 100000)), '{}') into xpd from (
    select k, v from jsonb_each_text(case when jsonb_typeof(p->'xp_by_day') = 'object' then p->'xp_by_day' else '{}' end) t(k, v)
    where akyl.is_day(k) order by k desc limit 30
  ) x;

  insert into akyl.people as t (id, name, invite, restore, form_order, xp, streak, longest, lessons, active_days, xp_by_day, state)
  values (u, nm, akyl.code(10), akyl.code(20), akyl.int_in(p->>'order', 0, 1), akyl.int_in(p->>'xp', 0, 10000000),
          akyl.int_in(p->>'streak', 0, 5000), akyl.int_in(p->>'longest', 0, 5000), akyl.int_in(p->>'lessons', 0, 1000), days, xpd, p->'state')
  on conflict (id) do update set
    name = excluded.name, xp = excluded.xp, streak = excluded.streak, longest = excluded.longest, lessons = excluded.lessons,
    active_days = excluded.active_days, xp_by_day = excluded.xp_by_day, state = coalesce(excluded.state, t.state), updated_at = now();

  for e in select x from jsonb_array_elements(case when jsonb_typeof(p->'events') = 'array' then p->'events' else '[]' end) x limit 200 loop
    continue when coalesce(e->>'kind', '') not in ('lesson', 'test', 'review', 'feel') or akyl.clean(e->>'ref', 40) is null or not akyl.is_day(e->>'day');
    insert into akyl.results as r (person_id, kind, ref, day, right_n, total_n, seconds, form, by_kind, missed)
    values (u, e->>'kind', akyl.clean(e->>'ref', 40), e->>'day',
            least(akyl.int_in(e->>'right', 0, 100), akyl.int_in(e->>'total', 1, 100)), akyl.int_in(e->>'total', 1, 100), akyl.int_in(e->>'seconds', 0, 86400),
            case when e->>'form' in ('A', 'B') then e->>'form' end,
            case when jsonb_typeof(e->'by') = 'object' and octet_length((e->'by')::text) < 1000 then e->'by' else '{}' end,
            coalesce((select array_agg(left(m, 12)) from (select m from jsonb_array_elements_text(case when jsonb_typeof(e->'missed') = 'array' then e->'missed' else '[]' end) m limit 60) q), '{}'))
    on conflict (person_id, kind, ref) do update set right_n = excluded.right_n, day = excluded.day where r.kind = 'feel';
  end loop;
  return akyl.view(u);
end $$;

create or replace function public.akyl_add_friend(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := akyl.me();
  f akyl.people;
begin
  perform akyl.must_exist(u);
  select * into f from akyl.people where invite = upper(btrim(p_code));
  if not found then raise exception 'Ссылка не найдена' using errcode = 'PT404'; end if;
  if f.id = u then raise exception 'Это твоя собственная ссылка' using errcode = 'PT400'; end if;
  if (select count(*) from akyl.friends where a in (u, f.id)) >= 400 then raise exception 'Слишком много друзей' using errcode = 'PT409'; end if;
  insert into akyl.friends (a, b) values (u, f.id), (f.id, u) on conflict do nothing;
  return jsonb_build_object('name', f.name);
end $$;

create or replace function public.akyl_remove_friend(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from akyl.friends where (a = akyl.me() and b = p_id) or (a = p_id and b = akyl.me())
$$;

create or replace function public.akyl_nudge(p_to uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := akyl.me();
begin
  if p_to = u or not akyl.knows(u, p_to) then raise exception 'Это не твой друг' using errcode = 'PT403'; end if;
  insert into akyl.nudges (from_id, to_id, day) values (u, p_to, akyl.today()) on conflict do nothing;
  return found;
end $$;

create or replace function public.akyl_create_group(p_title text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := akyl.me();
  t text := akyl.clean(p_title, 40);
  c text;
begin
  perform akyl.must_exist(u);
  if t is null then raise exception 'Назови группу' using errcode = 'PT400'; end if;
  if (select count(*) from akyl.groups where owner = u) >= 20 then raise exception 'Не больше 20 групп' using errcode = 'PT409'; end if;
  loop
    c := akyl.code(6);
    exit when not exists (select 1 from akyl.groups where code = c);
  end loop;
  insert into akyl.groups (code, title, owner) values (c, t, u);
  return jsonb_build_object('code', c, 'title', t);
end $$;

create or replace function public.akyl_join_group(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := akyl.me();
  g akyl.groups;
  seat int;
begin
  perform akyl.must_exist(u);
  select * into g from akyl.groups where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'Группа с таким кодом не найдена' using errcode = 'PT404'; end if;
  if g.owner = u then raise exception 'Ты ведёшь эту группу' using errcode = 'PT400'; end if;
  if not exists (select 1 from akyl.members where person_id = u and group_id = g.id) then
    if (select count(*) from akyl.members where group_id = g.id) >= 60 then raise exception 'В группе уже 60 человек' using errcode = 'PT409'; end if;
    -- Половина участников начинает с формы А, половина с формы Б, по порядку вступления во все группы ведущего.
    select count(*) into seat from akyl.members m join akyl.groups x on x.id = m.group_id where x.owner = g.owner and m.person_id <> u;
    insert into akyl.members (person_id, group_id) values (u, g.id)
    on conflict (person_id) do update set group_id = excluded.group_id, joined = excluded.joined;
    if not exists (select 1 from akyl.results where person_id = u and kind = 'test') then
      update akyl.people set form_order = seat % 2 where id = u;
    end if;
  end if;
  return akyl.view(u);
end $$;

create or replace function public.akyl_leave_group() returns void
language sql security definer set search_path = '' as $$ delete from akyl.members where person_id = akyl.me() $$;

/* Ведущий убирает лишнего человека из своей группы. */
create or replace function public.akyl_kick(p_person uuid) returns void
language sql security definer set search_path = '' as $$
  delete from akyl.members m using akyl.groups g where g.id = m.group_id and g.owner = akyl.me() and m.person_id = p_person
$$;

create or replace function public.akyl_delete_group(p_code text) returns void
language sql security definer set search_path = '' as $$ delete from akyl.groups where owner = akyl.me() and code = upper(btrim(p_code)) $$;

/* Отчёт видит только ведущий и только по своим группам. */
create or replace function public.akyl_report() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'code', g.code, 'title', g.title,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'joined', m.joined, 'active_days', p.active_days,
        'events', coalesce((
          select jsonb_agg(jsonb_build_object('kind', r.kind, 'ref', r.ref, 'day', r.day, 'right', r.right_n, 'total', r.total_n,
                                              'seconds', r.seconds, 'form', r.form, 'by', r.by_kind, 'missed', r.missed) order by r.created_at)
          from akyl.results r where r.person_id = p.id), '[]')
      ) order by p.name)
      from akyl.members m join akyl.people p on p.id = m.person_id where m.group_id = g.id), '[]')
  ) order by g.created_at), '[]')
  from akyl.groups g where g.owner = akyl.me()
$$;

/* Перенос прогресса на другой телефон или браузер по секретному коду. */
create or replace function public.akyl_restore(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := akyl.me();
  old akyl.people;
begin
  select * into old from akyl.people where restore = upper(btrim(p_code)) for update;
  if not found then raise exception 'Код переноса не найден' using errcode = 'PT404'; end if;
  if old.id <> u then
    if exists (select 1 from akyl.groups where owner = u) then raise exception 'На этом устройстве есть твои группы, переносить сюда нельзя' using errcode = 'PT409'; end if;
    delete from akyl.people where id = u;
    update akyl.people set id = u, restore = akyl.code(20), updated_at = now() where id = old.id;
  end if;
  return jsonb_build_object('state', old.state) || akyl.view(u);
end $$;

/* Удаляет всё, что сервер знает об ученике. */
create or replace function public.akyl_forget() returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := akyl.me();
begin
  delete from akyl.people where id = u;
  begin
    delete from auth.users where id = u;
  exception when insufficient_privilege then null; -- данных уже нет, пустая учётная запись не мешает
  end;
end $$;

-- ---------- только для серверной функции tutor ----------
/* Списывает одно сообщение. -1: у ученика кончился дневной лимит, -2: кончился общий. */
create or replace function public.akyl_tutor_take(p_person uuid, p_limit int, p_global int) returns int
language plpgsql security definer set search_path = '' as $$
declare used int;
begin
  perform akyl.must_exist(p_person);
  if p_global > 0 and (select coalesce(sum(n), 0) from akyl.tutor_use where day = akyl.today()) >= p_global then return -2; end if;
  insert into akyl.tutor_use as t (person_id, day, n) values (p_person, akyl.today(), 1)
  on conflict (person_id, day) do update set n = t.n + 1 where t.n < p_limit
  returning n into used;
  return coalesce(used, -1);
end $$;
create or replace function public.akyl_tutor_back(p_person uuid) returns void
language sql security definer set search_path = '' as $$
  update akyl.tutor_use set n = greatest(0, n - 1) where person_id = p_person and day = akyl.today()
$$;

-- ---------- кому что можно вызывать ----------
revoke execute on all functions in schema akyl from public, anon, authenticated;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'akyl\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', f);
    if f::text like '%akyl_tutor_%' then
      execute format('grant execute on function %s to service_role', f);
    else
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
