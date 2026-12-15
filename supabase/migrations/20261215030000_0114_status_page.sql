-- 0114 — публичная страница статуса /status (как papermark.openstatus.dev).
-- Проверки делает сама база: pg_cron раз в 5 минут шлёт pg_net-запросы на адреса сайта,
-- в следующий тик собирает ответы (код, время) в status_checks. Так мониторинг не зависит
-- от Vercel Cron (там раз в день) и замечает, когда сайт не отвечает вовсе.
-- Инциденты и плановые работы пишет админ (Admin → Status), страница читает их публично.

/* ---------- 1. что проверяем ---------- */
create table if not exists public.status_services (
  key     text primary key,
  name    text not null,
  path    text not null,          -- путь на сайте (private.notify_config.site_url + path)
  sort    int  not null default 0,
  active  boolean not null default true
);
alter table public.status_services enable row level security;
drop policy if exists status_services_read on public.status_services;
create policy status_services_read on public.status_services for select using (true);
drop policy if exists status_services_admin on public.status_services;
create policy status_services_admin on public.status_services for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into public.status_services (key, name, path, sort) values
  ('site',     'Website',           '/',                            10),
  ('catalog',  'Listings & search', '/for-sale',                    20),
  ('projects', 'New developments',  '/developments',                30),
  ('database', 'Database',          '/api/health?check=db',         40),
  ('auth',     'Sign-in',           '/api/health?check=auth',       50),
  ('photos',   'Photos',            '/api/health?check=storage',    60),
  ('api',      'Public API',        '/api/v1/listings?limit=1',     70)
on conflict (key) do nothing;

/* ---------- 2. результаты ---------- */
create table if not exists public.status_checks (
  id         bigint generated always as identity primary key,
  service    text not null,
  checked_at timestamptz not null default now(),
  ok         boolean not null,
  code       int,
  ms         int
);
create index if not exists status_checks_service_at on public.status_checks (service, checked_at desc);
create index if not exists status_checks_at on public.status_checks (checked_at);
-- напрямую не читается: только сводки через функции ниже
alter table public.status_checks enable row level security;

create table if not exists private.status_pending (
  request_id bigint primary key,
  service    text not null,
  sent_at    timestamptz not null default now()
);

/* ---------- 3. тик: собрать ответы, отправить новые запросы ---------- */
-- «Работает» — ответ быстрее 10 с и код ниже 500 (401 у API без ключа — это живой API).
create or replace function public.status_tick()
returns void language plpgsql security definer set search_path = public as $$
declare
  base text := (select site_url from private.notify_config where id = 1);
  s record;
  rid bigint;
begin
  -- 1) ответы прошлого тика
  begin
    insert into public.status_checks (service, checked_at, ok, code, ms)
    select p.service, p.sent_at,
      (not coalesce(r.timed_out, false) and r.error_msg is null and r.status_code between 200 and 499),
      r.status_code,
      greatest(0, round(extract(epoch from (r.created - p.sent_at)) * 1000))::int
    from private.status_pending p join net._http_response r on r.id = p.request_id;
    delete from private.status_pending p using net._http_response r where r.id = p.request_id;
  exception when others then
    raise notice 'status_tick: pg_net responses unavailable (%)', sqlerrm;
  end;
  -- ответ так и не пришёл — считаем падением
  insert into public.status_checks (service, checked_at, ok, code, ms)
  select service, sent_at, false, null, null from private.status_pending where sent_at < now() - interval '3 minutes';
  delete from private.status_pending where sent_at < now() - interval '3 minutes';

  -- 2) новые запросы
  if base is null then return; end if;
  for s in select key, path from public.status_services where active order by sort loop
    begin
      execute format('select net.http_get(url := %L, headers := %L::jsonb, timeout_milliseconds := 10000)',
        base || s.path, jsonb_build_object('User-Agent', 'HogarliStatus/1.0', 'Cache-Control', 'no-cache')::text)
        into rid;
      insert into private.status_pending (request_id, service) values (rid, s.key) on conflict do nothing;
    exception when others then
      raise notice 'status_tick: pg_net unavailable (%)', sqlerrm;
      return;
    end;
  end loop;

  -- 3) храним 120 дней
  delete from public.status_checks where checked_at < now() - interval '120 days';
end $$;
revoke all on function public.status_tick() from public, anon, authenticated;

do $$
begin
  perform cron.schedule('status-tick', '*/5 * * * *', 'select public.status_tick()');
exception when others then
  raise notice 'pg_cron unavailable (%)', sqlerrm;
end $$;

/* ---------- 4. сводки для страницы ---------- */
-- По дням (UTC): сколько проверок, сколько упало, сколько медленных (> 4 с), среднее время.
create or replace function public.status_daily(p_days int default 90)
returns table (service text, day date, total int, failed int, slow int, avg_ms int)
language sql stable security definer set search_path = public as $$
  select c.service, (c.checked_at at time zone 'utc')::date,
    count(*)::int, count(*) filter (where not c.ok)::int,
    count(*) filter (where c.ok and c.ms > 4000)::int,
    coalesce(round(avg(c.ms) filter (where c.ok)), 0)::int
  from public.status_checks c
  where c.checked_at >= (now() at time zone 'utc')::date - (least(greatest(p_days, 1), 120) - 1)
  group by 1, 2
$$;
revoke all on function public.status_daily(int) from public;
grant execute on function public.status_daily(int) to anon, authenticated;

-- Последние проверки каждого сервиса за 20 минут: текущее состояние.
create or replace function public.status_now()
returns table (service text, checked_at timestamptz, ok boolean, ms int, fails int)
language sql stable security definer set search_path = public as $$
  select distinct on (c.service) c.service, c.checked_at, c.ok, c.ms,
    (select count(*)::int from public.status_checks x
      where x.service = c.service and not x.ok and x.checked_at > now() - interval '20 minutes')
  from public.status_checks c
  where c.checked_at > now() - interval '20 minutes'
  order by c.service, c.checked_at desc
$$;
revoke all on function public.status_now() from public;
grant execute on function public.status_now() to anon, authenticated;

/* ---------- 5. инциденты и плановые работы ---------- */
create table if not exists public.status_incidents (
  id          bigint generated always as identity primary key,
  title       text not null check (length(title) between 3 and 160),
  message     text not null default '' check (length(message) <= 4000),
  impact      text not null default 'minor' check (impact in ('minor', 'major', 'maintenance')),
  state       text not null default 'investigating'
              check (state in ('investigating', 'identified', 'monitoring', 'resolved', 'scheduled')),
  services    text[] not null default '{}',
  started_at  timestamptz not null default now(),
  resolved_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists status_incidents_started on public.status_incidents (started_at desc);
alter table public.status_incidents enable row level security;
drop policy if exists status_incidents_read on public.status_incidents;
create policy status_incidents_read on public.status_incidents for select using (true);
drop policy if exists status_incidents_admin on public.status_incidents;
create policy status_incidents_admin on public.status_incidents for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.status_incidents, public.status_services to anon, authenticated;
grant insert, update, delete on public.status_incidents to authenticated;
