/*
 * 0098 — оплата за 3 месяца. Помесячно больше не продаём (решение Edward 10.12.2026): новые подписки —
 * 'quarter' (Stripe: month × 3, PayPal: MONTH × 3) или 'year'. Старые 'month' продолжают работать.
 * Цена за 3 месяца не хранится: её считает сервер из price_month_cents (lib/billingShared.ts, periodCents).
 */
alter table public.billing_subscriptions drop constraint if exists billing_subscriptions_billing_interval_check;
alter table public.billing_subscriptions add constraint billing_subscriptions_billing_interval_check
  check (billing_interval in ('month', 'quarter', 'year', 'manual'));

alter table private.billing_paypal_plans drop constraint if exists billing_paypal_plans_billing_interval_check;
alter table private.billing_paypal_plans add constraint billing_paypal_plans_billing_interval_check
  check (billing_interval in ('month', 'quarter', 'year'));

/* billing_sync (0072) и billing_sync_paypal (0096) сводили всё, кроме 'year', к 'month' — теперь пропускают и 'quarter'.
   Тело функций не переписываем вручную: берём текущее определение и меняем одно выражение. */
do $$
declare d text;
begin
  for d in
    select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('billing_sync', 'billing_sync_paypal')
  loop
    if position($q$case when p_interval = 'year' then 'year' else 'month' end$q$ in d) = 0 then
      raise exception 'billing interval expression not found, update 0098';
    end if;
    execute replace(d, $q$case when p_interval = 'year' then 'year' else 'month' end$q$,
                       $q$case when p_interval in ('year', 'quarter') then p_interval else 'month' end$q$);
  end loop;
end $$;
