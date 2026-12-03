-- 0077: щомісячний звіт забудовнику і листи підписникам ЖК про ціни
--
-- 1. dev_month_report — 1-го числа: по кожному ЖК перегляди, контакти, заявки, візити, угоди,
--    звідки прийшли перегляди і місце серед ЖК того ж міста. Один лист на власника ЖК.
--    Адмінам не шлемо: поки ЖК веде Hogarli, звіт піде забудовнику після передачі (developer handover).
-- 2. dev_price_alert — щодня: тим, хто стежить за ЖК (0068), якщо ціна квартири знизилась
--    або зʼявились нові квартири в продажу.

/* ---------- 1. щомісячний звіт ---------- */
create or replace function public.developer_month_report_tick()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with ev as (
    select coalesce(e.development_id, li.development_id) as dev,
      count(*) filter (where e.kind in ('view', 'dev_view') and e.created_at >= now() - interval '30 days') as views,
      count(*) filter (where e.kind in ('view', 'dev_view') and e.created_at <  now() - interval '30 days') as views_prev,
      count(*) filter (where e.kind in ('phone', 'whatsapp', 'viber', 'telegram') and e.created_at >= now() - interval '30 days') as contacts
    from public.listing_events e
    left join public.listings li on li.id = e.listing_id
    where e.created_at >= now() - interval '60 days' and coalesce(e.development_id, li.development_id) is not null
    group by 1
  ), src as (
    select x.dev, jsonb_object_agg(x.source, x.n) as items
    from (
      select coalesce(e.development_id, li.development_id) as dev, coalesce(nullif(e.source, ''), 'other') as source, count(*) as n
      from public.listing_events e
      left join public.listings li on li.id = e.listing_id
      where e.kind in ('view', 'dev_view') and e.created_at >= now() - interval '30 days'
        and coalesce(e.development_id, li.development_id) is not null
      group by 1, 2
    ) x
    group by x.dev
  ), ld as (
    select li.development_id as dev,
      count(*) filter (where l.created_at >= now() - interval '30 days') as leads,
      count(*) filter (where l.created_at <  now() - interval '30 days') as leads_prev,
      count(*) filter (where l.channel = 'visit' and l.created_at >= now() - interval '30 days') as visits,
      count(*) filter (where l.status = 'deal' and l.created_at >= now() - interval '30 days') as deals
    from public.leads l
    join public.listings li on li.id = l.listing_id
    where l.created_at >= now() - interval '60 days' and li.development_id is not null
    group by 1
  ), base as (
    select d.id, d.name, d.slug, d.island, d.agent_id,
      coalesce(ev.views, 0) as views, coalesce(ev.views_prev, 0) as views_prev, coalesce(ev.contacts, 0) as contacts,
      coalesce(ld.leads, 0) as leads, coalesce(ld.leads_prev, 0) as leads_prev, coalesce(ld.visits, 0) as visits,
      coalesce(ld.deals, 0) as deals, coalesce(src.items, '{}'::jsonb) as sources,
      (select count(*) from public.development_follows f where f.development_id = d.id) as followers
    from public.developments d
    left join ev on ev.dev = d.id
    left join ld on ld.dev = d.id
    left join src on src.dev = d.id
    where d.active and d.agent_id is not null
  ), ranked as (
    select b.*,
      (select round(avg(o.views)) from base o where o.island = b.island and o.id <> b.id) as city_avg,
      (select count(*) from base o where o.island = b.island and o.views > b.views) + 1 as city_rank,
      (select count(*) from base o where o.island = b.island) as city_total
    from base b
  ), per_owner as (
    select r.agent_id, jsonb_agg(jsonb_build_object(
      'name', r.name, 'slug', r.slug, 'city', r.island,
      'views', r.views, 'viewsPrev', r.views_prev, 'contacts', r.contacts,
      'leads', r.leads, 'leadsPrev', r.leads_prev, 'visits', r.visits, 'deals', r.deals,
      'followers', r.followers, 'sources', r.sources,
      'cityAvg', coalesce(r.city_avg, 0), 'cityRank', r.city_rank, 'cityTotal', r.city_total
    ) order by r.views desc) as projects
    from ranked r
    group by r.agent_id
  ), ins as (
    insert into public.notify_outbox (kind, user_id, payload)
    select 'dev_month_report', o.agent_id, jsonb_build_object(
      'from', to_char(now() - interval '30 days', 'YYYY-MM-DD'), 'to', to_char(now(), 'YYYY-MM-DD'),
      'projects', o.projects)
    from per_owner o
    join public.profiles p on p.id = o.agent_id
    where p.active and not coalesce(p.is_admin, false)
    returning 1
  )
  select count(*) into n from ins;
  return n;
end $$;
revoke all on function public.developer_month_report_tick() from public, anon, authenticated;

/* ---------- 2. ціни для тих, хто стежить за ЖК ---------- */
alter table public.development_follows add column if not exists alerted_at timestamptz;

create or replace function public.dev_follow_prices_tick()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with f as (
    select f.development_id, f.user_id, coalesce(f.alerted_at, f.created_at) as since
    from public.development_follows f
    join public.developments d on d.id = f.development_id and d.active
  ), moves as (
    -- кожна зміна ціни з попередньою ціною тієї ж квартири
    select p.listing_id, p.price, p.changed_at,
      lag(p.price) over (partition by p.listing_id order by p.changed_at) as old_price
    from public.listing_prices p
    join public.listings li on li.id = p.listing_id and li.development_id is not null
    where p.changed_at >= now() - interval '40 days'
  ), drops as (
    select f.development_id, f.user_id,
      jsonb_agg(jsonb_build_object('id', li.id, 'title', li.title, 'oldPrice', m.old_price, 'price', m.price)
        order by (m.old_price - m.price) desc) as items
    from f
    join public.listings li on li.development_id = f.development_id and li.active and li.review = 'approved'
    join moves m on m.listing_id = li.id and m.changed_at > f.since and m.old_price is not null and m.price < m.old_price
    group by f.development_id, f.user_id
  ), fresh as (
    select f.development_id, f.user_id, count(*) as units
    from f
    join public.listings li on li.development_id = f.development_id and li.active and li.review = 'approved'
      and li.created_at > f.since
    group by f.development_id, f.user_id
  ), due as (
    select f.development_id, f.user_id, coalesce(dr.items, '[]'::jsonb) as drops, coalesce(fr.units, 0) as fresh
    from f
    left join drops dr on dr.development_id = f.development_id and dr.user_id = f.user_id
    left join fresh fr on fr.development_id = f.development_id and fr.user_id = f.user_id
    where dr.items is not null or fr.units > 0
  ), ins as (
    insert into public.notify_outbox (kind, user_id, payload)
    select 'dev_price_alert', u.user_id, jsonb_build_object(
      'development', d.name, 'slug', d.slug, 'drops', u.drops, 'fresh', u.fresh)
    from due u
    join public.developments d on d.id = u.development_id
    returning 1
  ), mark as (
    update public.development_follows df set alerted_at = now()
    from f where df.development_id = f.development_id and df.user_id = f.user_id
    returning 1
  )
  select (select count(*) from ins) + 0 * (select count(*) from mark) into n;
  return n;
end $$;
revoke all on function public.dev_follow_prices_tick() from public, anon, authenticated;

/* ---------- черга: dev_price_alert — за налаштуванням «добірки», як dev_news ---------- */
create or replace function public.notify_claim(p_secret text, p_limit int default 25)
returns table (id bigint, kind text, email text, name text, telegram_chat_id bigint, unsub_token text, payload jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  with batch as (
    select o.id from public.notify_outbox o
    where o.sent_at is null and o.attempts < 5
      and (o.locked_at is null or o.locked_at < now() - interval '10 minutes')
    order by o.id limit least(greatest(p_limit, 1), 100)
    for update skip locked
  ), upd as (
    update public.notify_outbox o set attempts = o.attempts + 1, locked_at = now()
    from batch b where o.id = b.id
    returning o.*
  )
  select u.id, u.kind,
    case
      when u.user_id is null then u.email
      when not p.active then ''
      when u.kind in ('price_drop', 'saved_search', 'review_request', 'dev_news', 'dev_price_alert') and not coalesce(s.email_alerts, true) then ''
      when u.kind not in ('price_drop', 'saved_search', 'review_request', 'dev_news', 'dev_price_alert') and not coalesce(s.email_leads, true) then ''
      else coalesce(p.email, '')
    end,
    coalesce(p.name, u.payload->>'name', ''),
    case when u.kind in ('lead_agent', 'lead_remind_agent', 'visit_reminder_agent', 'expiring', 'review_result', 'moderation', 'report')
      and coalesce(p.active, false) then s.telegram_chat_id end,
    case when u.user_id is not null then s.unsub_token end,
    u.payload
  from upd u
  left join public.profiles p on p.id = u.user_id
  left join public.notify_settings s on s.user_id = u.user_id
  order by u.id;
end $$;
revoke all on function public.notify_claim(text, int) from public;
grant execute on function public.notify_claim(text, int) to anon, authenticated;

do $$
begin
  -- 1-го числа, 14:00 UTC (8:00 у Гондурасі); ціни — щодня о 15:00 UTC (9:00)
  perform cron.schedule('developer-month-report', '0 14 1 * *', 'select public.developer_month_report_tick()');
  perform cron.schedule('dev-follow-prices', '0 15 * * *', 'select public.dev_follow_prices_tick()');
exception when others then
  raise notice 'pg_cron unavailable (%)', sqlerrm;
end $$;
