-- 0095: промокоди на тариф. Адмін створює код (тариф, на скільки днів, скільки разів, до якої дати),
-- агенція або ріелтор вводить його на вкладці Plan і отримує ручний тариф до now() + days, без картки.
-- Один промокод на акаунт за весь час. Скрипт можна запускати повторно.
begin;

create table if not exists public.billing_promo_codes (
  code        text primary key check (code ~ '^[A-Z0-9-]{3,32}$'),
  plan_id     text not null references public.billing_plans(id),
  days        int  not null default 90 check (days between 1 and 365),
  audience    text not null default 'any' check (audience in ('any', 'agency', 'agent')),
  max_uses    int  check (max_uses is null or max_uses > 0),
  expires_at  timestamptz,
  active      boolean not null default true,
  note        text not null default '' check (length(note) <= 300),
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.billing_promo_redemptions (
  id              uuid primary key default gen_random_uuid(),
  code            text not null references public.billing_promo_codes(code) on delete cascade,
  subject_kind    text not null check (subject_kind in ('agency', 'agent')),
  subject_id      uuid not null,
  subscription_id uuid references public.billing_subscriptions(id) on delete set null,
  redeemed_by     uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
-- один промокод на акаунт
create unique index if not exists billing_promo_redemptions_subject_idx
  on public.billing_promo_redemptions (subject_kind, subject_id);
create index if not exists billing_promo_redemptions_code_idx on public.billing_promo_redemptions (code);

alter table public.billing_promo_codes enable row level security;
alter table public.billing_promo_redemptions enable row level security;

drop policy if exists billing_promo_codes_admin on public.billing_promo_codes;
create policy billing_promo_codes_admin on public.billing_promo_codes
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists billing_promo_redemptions_admin on public.billing_promo_redemptions;
create policy billing_promo_redemptions_admin on public.billing_promo_redemptions
  for select using (public.is_admin());

/** Ввести промокод: перевірки, ручний тариф до now() + days і запис про використання. */
create or replace function public.billing_redeem_promo(p_kind text, p_id uuid, p_code text)
returns public.billing_subscriptions language plpgsql security definer set search_path = public as $$
declare
  v_code public.billing_promo_codes;
  v_used int;
  v_row  public.billing_subscriptions;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind not in ('agency', 'agent') or not public.billing_can_manage(p_kind, p_id) then
    raise exception 'Only the account owner can use a promo code' using errcode = '42501';
  end if;

  select * into v_code from public.billing_promo_codes
    where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found or not v_code.active or (v_code.expires_at is not null and v_code.expires_at <= now()) then
    raise exception 'This promo code is not valid' using errcode = 'P0002';
  end if;
  if v_code.audience <> 'any' and v_code.audience <> p_kind then
    raise exception 'This promo code is for %', case v_code.audience when 'agency' then 'agencies' else 'independent agents' end
      using errcode = '22023';
  end if;
  select count(*) into v_used from public.billing_promo_redemptions where code = v_code.code;
  if v_code.max_uses is not null and v_used >= v_code.max_uses then
    raise exception 'This promo code has been used up' using errcode = '22023';
  end if;
  if exists (select 1 from public.billing_promo_redemptions where subject_kind = p_kind and subject_id = p_id) then
    raise exception 'This account has already used a promo code' using errcode = '22023';
  end if;
  if exists (select 1 from public.billing_subscriptions s where s.subject_kind = p_kind and s.subject_id = p_id
             and not s.manual and s.status in ('trialing', 'active', 'past_due')) then
    raise exception 'This account already has a paid plan' using errcode = '22023';
  end if;

  insert into public.billing_subscriptions (subject_kind, subject_id, plan_id, billing_interval, status, manual,
    current_period_start, current_period_end, note, created_by)
  values (p_kind, p_id, v_code.plan_id, 'manual', 'active', true, now(), now() + make_interval(days => v_code.days),
    left('Promo code ' || v_code.code, 300), auth.uid())
  returning * into v_row;

  insert into public.billing_promo_redemptions (code, subject_kind, subject_id, subscription_id, redeemed_by)
  values (v_code.code, p_kind, p_id, v_row.id, auth.uid());
  return v_row;
end $$;

revoke all on function public.billing_redeem_promo(text, uuid, text) from public;
grant execute on function public.billing_redeem_promo(text, uuid, text) to authenticated;

commit;
