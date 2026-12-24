-- 0129 — маркетингові ланцюжки листів (план «Маркетинг Hogarli», 24.12.2026).
-- marketing_contacts: одна людина в одному ланцюжку. Два ланцюжки на старт:
--   buyer_roatan      — лід-магніт «Roatán Buyer’s Guide 2027» (форма LeadMagnetForm), 6 листів за 21 день;
--   agent_onboarding  — новий ріелтор (role = 'agent'), 6 листів за 14 днів, крок пропускається, якщо вже зроблено.
-- step — останній відправлений (або пропущений) крок, next_at — коли наступний. Відправляє /api/cron/marketing.
-- Адреси бачить лише адмін; анонім пише тільки через marketing_subscribe, крон — через функції з секретом.

create table if not exists public.marketing_contacts (
  id               bigint generated always as identity primary key,
  email            text not null,
  user_id          uuid references public.profiles(id) on delete cascade,
  lang             text not null default 'en' check (lang in ('en', 'es')),
  sequence         text not null check (sequence in ('buyer_roatan', 'agent_onboarding')),
  magnet           text not null default '',
  area             text not null default '',
  source           jsonb not null default '{}'::jsonb,
  token            text not null default encode(gen_random_bytes(24), 'hex'),
  step             int not null default 0,
  next_at          timestamptz,
  created_at       timestamptz not null default now(),
  last_sent_at     timestamptz,
  finished_at      timestamptz,
  unsubscribed_at  timestamptz,
  last_error       text not null default ''
);
create unique index if not exists marketing_contacts_email_seq_idx on public.marketing_contacts (lower(email), sequence);
create unique index if not exists marketing_contacts_token_idx on public.marketing_contacts (token);
create index if not exists marketing_contacts_due_idx on public.marketing_contacts (next_at)
  where finished_at is null and unsubscribed_at is null;

alter table public.marketing_contacts enable row level security;
revoke all on public.marketing_contacts from anon, authenticated;
drop policy if exists marketing_contacts_admin on public.marketing_contacts;
create policy marketing_contacts_admin on public.marketing_contacts for select using (public.is_admin());
grant select on public.marketing_contacts to authenticated;

/**
 * Підписка з лід-магніту (лише buyer_roatan). Повертає id і токен для нової або поверненої адреси —
 * тоді сайт шле перший лист із гайдом; для вже активної — порожньо (без повторного листа, адресу не розкриває).
 */
create or replace function public.marketing_subscribe(p_email text, p_lang text, p_magnet text, p_area text, p_source jsonb)
returns table (id bigint, token text) language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(coalesce(p_email, ''))); r public.marketing_contacts; new_id bigint; new_token text;
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 200 then
    raise exception 'Invalid email' using errcode = '22023';
  end if;
  select * into r from public.marketing_contacts c where lower(c.email) = e and c.sequence = 'buyer_roatan';
  if found and r.unsubscribed_at is null then return; end if;
  if found then
    update public.marketing_contacts c set unsubscribed_at = null, finished_at = null, step = 0, next_at = null,
      lang = case when p_lang = 'es' then 'es' else 'en' end, magnet = left(coalesce(p_magnet, ''), 60),
      area = left(coalesce(p_area, ''), 80)
      where c.id = r.id;
    return query select r.id, r.token;
    return;
  end if;
  insert into public.marketing_contacts as c (email, lang, sequence, magnet, area, source)
    values (e, case when p_lang = 'es' then 'es' else 'en' end, 'buyer_roatan', left(coalesce(p_magnet, ''), 60),
      left(coalesce(p_area, ''), 80), coalesce(p_source, '{}'::jsonb))
    returning c.id, c.token into new_id, new_token;
  return query select new_id, new_token;
end $$;
revoke all on function public.marketing_subscribe(text, text, text, text, jsonb) from public;
grant execute on function public.marketing_subscribe(text, text, text, text, jsonb) to anon, authenticated;

create or replace function public.marketing_unsubscribe(p_token text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.marketing_contacts set unsubscribed_at = coalesce(unsubscribed_at, now()) where token = p_token;
  return found;
end $$;
revoke all on function public.marketing_unsubscribe(text) from public;
grant execute on function public.marketing_unsubscribe(text) to anon, authenticated;

/**
 * Нові ріелтори в онбординг: акаунти агентів, створені після p_since (і не старші за 3 дні — старій базі
 * масової розсилки не буде). Мова — user_metadata.lang. Повертає, скільки додали.
 */
create or replace function public.marketing_enroll_agents(p_secret text, p_since timestamptz)
returns int language plpgsql security definer set search_path = public, auth as $$
declare n int;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  insert into public.marketing_contacts (email, user_id, lang, sequence, next_at)
    select lower(u.email), p.id, case when u.raw_user_meta_data->>'lang' = 'es' then 'es' else 'en' end,
      'agent_onboarding', now()
    from public.profiles p join auth.users u on u.id = p.id
    where p.role = 'agent' and p.active and coalesce(u.email, '') <> ''
      and p.created_at >= greatest(p_since, now() - interval '3 days')
    on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.marketing_enroll_agents(text, timestamptz) from public;
grant execute on function public.marketing_enroll_agents(text, timestamptz) to anon, authenticated;

/** Кому настав час наступного листа; для ріелтора — стан кроків «Get started», щоб пропускати зроблене. */
create or replace function public.marketing_due(p_secret text, p_limit int)
returns table (
  id bigint, email text, lang text, sequence text, step int, token text, area text, created_at timestamptz,
  user_id uuid, name text, has_avatar boolean, has_contacts boolean, verified boolean,
  listings_total int, listings_active int, leads_total int
) language plpgsql stable security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select c.id, c.email, c.lang, c.sequence, c.step, c.token, c.area, c.created_at,
      c.user_id, coalesce(p.name, ''), coalesce(p.avatar, '') <> '',
      coalesce(p.phone, '') <> '' or coalesce(p.whatsapp, '') <> '', coalesce(p.verified, false),
      (select count(*)::int from public.listings l where l.agent_id = c.user_id),
      (select count(*)::int from public.listings l where l.agent_id = c.user_id and l.active),
      (select count(*)::int from public.leads d where d.agent_id = c.user_id)
    from public.marketing_contacts c
    left join public.profiles p on p.id = c.user_id
    where c.finished_at is null and c.unsubscribed_at is null and c.next_at is not null and c.next_at <= now()
      and (c.user_id is null or coalesce(p.active, false))
    order by c.next_at
    limit greatest(1, least(coalesce(p_limit, 200), 500));
end $$;
revoke all on function public.marketing_due(text, int) from public;
grant execute on function public.marketing_due(text, int) to anon, authenticated;

/** Записати крок: відправлено (p_sent) чи пропущено, коли наступний, або кінець ланцюжка. */
create or replace function public.marketing_mark(p_secret text, p_id bigint, p_step int, p_next_at timestamptz,
  p_finished boolean, p_sent boolean, p_error text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  update public.marketing_contacts set
    step = case when coalesce(p_error, '') = '' then p_step else step end,
    next_at = case when coalesce(p_error, '') = '' then p_next_at else now() + interval '1 day' end,
    finished_at = case when p_finished and coalesce(p_error, '') = '' then now() else finished_at end,
    last_sent_at = case when p_sent then now() else last_sent_at end,
    last_error = left(coalesce(p_error, ''), 300)
  where id = p_id;
end $$;
revoke all on function public.marketing_mark(text, bigint, int, timestamptz, boolean, boolean, text) from public;
grant execute on function public.marketing_mark(text, bigint, int, timestamptz, boolean, boolean, text) to anon, authenticated;
