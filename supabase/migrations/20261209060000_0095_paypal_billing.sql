/*
 * 0095 — оплата тарифу через PayPal (той самий акаунт PayPal, що в EverySub).
 *
 * 1. billing_subscriptions.provider — stripe чи paypal. Колонка stripe_subscription
 *    тримає id підписки провайдера (I-… у PayPal), тож унікальність і billing_live_sub не міняються.
 * 2. private.billing_paypal_plans — план PayPal на кожну пару «тариф · ціна · період · середовище».
 *    PayPal не дає задати ціну в самій оплаті, як Stripe price_data, тож план створюємо раз і памʼятаємо.
 *    stripe_customer у PayPal-рядків порожній: портал і рахунки Stripe їх не стосуються.
 * 3. billing_paypal_plan / billing_paypal_plan_save / billing_sync_paypal — лише для сервера з секретом
 *    private.promo_config (як billing_sync): вебхук приходить без сесії.
 */

alter table public.billing_subscriptions add column if not exists provider text not null default 'stripe';
alter table public.billing_subscriptions drop constraint if exists billing_subscriptions_provider_check;
alter table public.billing_subscriptions add constraint billing_subscriptions_provider_check
  check (provider in ('stripe', 'paypal'));

create table if not exists private.billing_paypal_plans (
  env            text not null check (env in ('live', 'sandbox')),
  plan_id        text not null references public.billing_plans(id) on delete cascade,
  billing_interval text not null check (billing_interval in ('month', 'year')),
  price_cents    int  not null check (price_cents > 0),
  currency       text not null,
  paypal_product text not null default '',
  paypal_plan    text not null,
  created_at     timestamptz not null default now(),
  primary key (env, plan_id, billing_interval, price_cents, currency)
);

create or replace function private.billing_secret_ok(p_secret text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_secret is not null and p_secret = (select secret from private.promo_config where id = 1)
$$;

/** План PayPal для тарифу з цією ціною, якщо вже створений. */
create or replace function public.billing_paypal_plan(
  p_secret text, p_env text, p_plan text, p_interval text, p_price int, p_currency text)
returns text language plpgsql stable security definer set search_path = public as $$
begin
  if not private.billing_secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return (select paypal_plan from private.billing_paypal_plans
    where env = p_env and plan_id = p_plan and billing_interval = p_interval
      and price_cents = p_price and currency = lower(p_currency));
end $$;

/** Запамʼятати план. Дві оплати одночасно — перемагає перший, обидві отримують його id. */
create or replace function public.billing_paypal_plan_save(
  p_secret text, p_env text, p_plan text, p_interval text, p_price int, p_currency text, p_product text, p_paypal_plan text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not private.billing_secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  insert into private.billing_paypal_plans (env, plan_id, billing_interval, price_cents, currency, paypal_product, paypal_plan)
  values (p_env, p_plan, p_interval, p_price, lower(p_currency), coalesce(p_product, ''), p_paypal_plan)
  on conflict do nothing;
  return (select paypal_plan from private.billing_paypal_plans
    where env = p_env and plan_id = p_plan and billing_interval = p_interval
      and price_cents = p_price and currency = lower(p_currency));
end $$;

/**
 * Стан підписки PayPal, перечитаний сервером у самого PayPal. Повторний виклик безпечний.
 * Кінець періоду, якого PayPal уже не віддає (скасована чи призупинена підписка), лишається попереднім;
 * «живий» статус без кінця періоду — це підписка, яку так і не оплатили, вона не діє.
 * Повертає рядок і id інших живих підписок PayPal цього акаунта — їх сервер скасовує (зміна тарифу).
 */
create or replace function public.billing_sync_paypal(
  p_secret text, p_kind text, p_id uuid, p_plan text, p_interval text, p_status text,
  p_subscription text, p_price int, p_currency text,
  p_start timestamptz, p_end timestamptz, p_trial_end timestamptz, p_cancel_at_end boolean, p_canceled_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_row public.billing_subscriptions;
begin
  if not private.billing_secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_kind not in ('agency', 'agent') or p_id is null or coalesce(p_subscription, '') = '' then
    raise exception 'Bad subscription data' using errcode = '22023';
  end if;
  if not exists (select 1 from public.billing_plans where id = p_plan) then
    raise exception 'Unknown plan %', p_plan using errcode = '22023';
  end if;

  insert into public.billing_subscriptions as s (
    subject_kind, subject_id, plan_id, billing_interval, status, provider, stripe_subscription,
    price_cents, currency, current_period_start, current_period_end, trial_end, cancel_at_period_end, canceled_at)
  values (p_kind, p_id, p_plan, case when p_interval = 'year' then 'year' else 'month' end, p_status, 'paypal',
    p_subscription, coalesce(p_price, 0), coalesce(p_currency, 'usd'),
    p_start, p_end, p_trial_end, coalesce(p_cancel_at_end, false), p_canceled_at)
  on conflict (stripe_subscription) do update set
    status = excluded.status,
    price_cents = excluded.price_cents, currency = excluded.currency,
    current_period_start = coalesce(excluded.current_period_start, s.current_period_start),
    current_period_end = coalesce(excluded.current_period_end, s.current_period_end),
    trial_end = coalesce(excluded.trial_end, s.trial_end),
    cancel_at_period_end = excluded.cancel_at_period_end,
    canceled_at = coalesce(excluded.canceled_at, s.canceled_at), updated_at = now()
  where s.provider = 'paypal'
  returning * into v_row;

  if v_row.id is null then raise exception 'Subscription belongs to another provider' using errcode = '22023'; end if;

  if v_row.status in ('trialing', 'active', 'past_due') and v_row.current_period_end is null then
    update public.billing_subscriptions set status = 'incomplete', updated_at = now() where id = v_row.id
      returning * into v_row;
  end if;

  return jsonb_build_object(
    'row', to_jsonb(v_row),
    'others', case when v_row.status in ('trialing', 'active') then coalesce((
      select jsonb_agg(s.stripe_subscription) from public.billing_subscriptions s
      where s.subject_kind = p_kind and s.subject_id = p_id and s.provider = 'paypal' and not s.manual
        and s.id <> v_row.id and s.created_at < v_row.created_at
        and s.status in ('trialing', 'active', 'past_due') and not s.cancel_at_period_end), '[]'::jsonb)
      else '[]'::jsonb end
  );
end $$;

revoke all on function public.billing_paypal_plan(text, text, text, text, int, text) from public;
revoke all on function public.billing_paypal_plan_save(text, text, text, text, int, text, text, text) from public;
revoke all on function public.billing_sync_paypal(text, text, uuid, text, text, text, text, int, text, timestamptz, timestamptz, timestamptz, boolean, timestamptz) from public;
grant execute on function public.billing_paypal_plan(text, text, text, text, int, text) to anon, authenticated;
grant execute on function public.billing_paypal_plan_save(text, text, text, text, int, text, text, text) to anon, authenticated;
grant execute on function public.billing_sync_paypal(text, text, uuid, text, text, text, text, int, text, timestamptz, timestamptz, timestamptz, boolean, timestamptz) to anon, authenticated;

notify pgrst, 'reload schema';
