/*
 * 0099 — разові оплати просування через PayPal.
 * pay_method = 'paypal', pay_ref — id списання (capture) у PayPal, stripe_session — id замовлення PayPal.
 */
alter table public.promo_campaigns drop constraint if exists promo_campaigns_pay_method_check;
alter table public.promo_campaigns add constraint promo_campaigns_pay_method_check
  check (pay_method in ('', 'stripe', 'paypal', 'manual', 'plan'));

create or replace function public.promo_activate(p_id uuid, p_method text, p_ref text default '', p_secret text default null)
returns public.promo_campaigns language plpgsql security definer set search_path = public as $$
declare
  v_row public.promo_campaigns;
  v_start timestamptz;
begin
  if not public.is_admin()
     and (p_secret is null or p_secret <> (select secret from private.promo_config where id = 1)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_row from public.promo_campaigns where id = p_id for update;
  if v_row.id is null then raise exception 'Campaign not found' using errcode = 'P0002'; end if;
  if v_row.status <> 'pending' then return v_row; end if;

  if v_row.product = 'bump' then
    v_start := now();
  else
    select greatest(now(), coalesce(max(ends_at), now())) into v_start from public.promo_campaigns
      where target_kind = v_row.target_kind and target_id = v_row.target_id and product = v_row.product
        and status = 'active' and ends_at > now();
  end if;

  update public.promo_campaigns set
    status = 'active', paid_at = now(), starts_at = v_start,
    ends_at = v_start + make_interval(days => days),
    pay_method = case when p_method in ('stripe', 'paypal', 'manual') then p_method else 'manual' end,
    pay_ref = left(coalesce(p_ref, ''), 200)
  where id = p_id returning * into v_row;

  if v_row.product = 'bump' and v_row.target_kind = 'listing' then
    update public.listings set bumped_at = now(), fresh_at = now() where id = v_row.target_id;
  end if;

  perform public.promo_apply(v_row.target_kind, v_row.target_id);
  return v_row;
end $$;

notify pgrst, 'reload schema';
