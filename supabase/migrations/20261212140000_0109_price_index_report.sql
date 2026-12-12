-- 0109: Roatán Property Report — щомісячний випуск «Індексу Hogarli» і розсилка пресі.
--
-- 1. price_index_snapshots — заморожений індекс за місяць: 1-го числа cron (/api/cron/price-index)
--    рахує індекс з відкритих оголошень і зберігає його як випуск за минулий місяць. Публічний архів
--    /market/price-index/2026-11 читає звідси, тож цифри у статтях журналістів не «пливуть».
-- 2. press_subscribers — журналісти й аналітики, які хочуть отримувати випуск листом. Адреси бачить
--    лише крон (через секрет) і адмін; підписка й відписка — через RPC без входу.

/* ---------- 1. випуски індексу ---------- */
create table if not exists public.price_index_snapshots (
  month       date primary key check (extract(day from month) = 1),
  data        jsonb not null,
  created_at  timestamptz not null default now()
);

alter table public.price_index_snapshots enable row level security;
drop policy if exists price_index_snapshots_read on public.price_index_snapshots;
create policy price_index_snapshots_read on public.price_index_snapshots for select using (true);
revoke all on public.price_index_snapshots from anon, authenticated;
grant select on public.price_index_snapshots to anon, authenticated;

create or replace function public.price_index_save(p_secret text, p_month date, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  insert into public.price_index_snapshots (month, data) values (p_month, p_data)
  on conflict (month) do update set data = excluded.data, created_at = now();
end $$;
revoke all on function public.price_index_save(text, date, jsonb) from public;
grant execute on function public.price_index_save(text, date, jsonb) to anon, authenticated;

/* ---------- 2. розсилка пресі ---------- */
create table if not exists public.press_subscribers (
  id               bigint generated always as identity primary key,
  email            text not null,
  name             text not null default '',
  outlet           text not null default '',
  lang             text not null default 'en' check (lang in ('en', 'es')),
  token            text not null default encode(gen_random_bytes(24), 'hex'),
  created_at       timestamptz not null default now(),
  unsubscribed_at  timestamptz,
  last_sent        date
);
create unique index if not exists press_subscribers_email_idx on public.press_subscribers (lower(email));
create unique index if not exists press_subscribers_token_idx on public.press_subscribers (token);

alter table public.press_subscribers enable row level security;
revoke all on public.press_subscribers from anon, authenticated;

drop policy if exists press_subscribers_admin on public.press_subscribers;
create policy press_subscribers_admin on public.press_subscribers for select using (public.is_admin());
grant select on public.press_subscribers to authenticated;

/**
 * Підписка: повертає токен лише для нової або поверненої адреси (щоб надіслати лист-привітання з
 * посиланням на відписку); для вже активної — null, без повторного листа. Чужу активну адресу не розкриває.
 */
create or replace function public.press_subscribe(p_email text, p_name text, p_outlet text, p_lang text)
returns text language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(coalesce(p_email, ''))); v_token text; v_active boolean;
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 200 then
    raise exception 'Invalid email' using errcode = '22023';
  end if;
  select token, unsubscribed_at is null into v_token, v_active from public.press_subscribers where lower(email) = e;
  if found and v_active then return null; end if;
  if found then
    update public.press_subscribers set unsubscribed_at = null, name = left(coalesce(p_name, ''), 120),
      outlet = left(coalesce(p_outlet, ''), 120), lang = case when p_lang = 'es' then 'es' else 'en' end
      where lower(email) = e;
    return v_token;
  end if;
  insert into public.press_subscribers (email, name, outlet, lang)
    values (e, left(coalesce(p_name, ''), 120), left(coalesce(p_outlet, ''), 120), case when p_lang = 'es' then 'es' else 'en' end)
    returning token into v_token;
  return v_token;
end $$;
revoke all on function public.press_subscribe(text, text, text, text) from public;
grant execute on function public.press_subscribe(text, text, text, text) to anon, authenticated;

create or replace function public.press_unsubscribe(p_token text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.press_subscribers set unsubscribed_at = coalesce(unsubscribed_at, now()) where token = p_token;
  return found;
end $$;
revoke all on function public.press_unsubscribe(text) from public;
grant execute on function public.press_unsubscribe(text) to anon, authenticated;

/** Кому слати випуск за місяць: активні, яким цей випуск ще не йшов. Лише з секретом крона. */
create or replace function public.press_recipients(p_secret text, p_month date)
returns table (id bigint, email text, name text, lang text, token text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query select s.id, s.email, s.name, s.lang, s.token from public.press_subscribers s
    where s.unsubscribed_at is null and (s.last_sent is null or s.last_sent < p_month)
    order by s.id;
end $$;
revoke all on function public.press_recipients(text, date) from public;
grant execute on function public.press_recipients(text, date) to anon, authenticated;

create or replace function public.press_mark_sent(p_secret text, p_id bigint, p_month date)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  update public.press_subscribers set last_sent = p_month where id = p_id;
end $$;
revoke all on function public.press_mark_sent(text, bigint, date) from public;
grant execute on function public.press_mark_sent(text, bigint, date) to anon, authenticated;
