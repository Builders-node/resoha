-- 0076: тарифи забудовника за проєкт (план «Hogarli: застройщики Гондураса», грудень 2026)
--
-- Proyecto $149 / міс і Proyecto Pro $349 / міс — ціна за кожен ЖК; з третього ЖК знижка 20%
-- (рахує застосунок, див. lib/billingShared.ts → planTotalCents). Hogarli Ventas — керований продаж,
-- видається лише вручну з адмінки (active = false: у кабінеті на вибір не показується).
-- Підписок на старі ціни немає, тож тарифи оновлюються на місці під тими ж id.

alter table public.billing_plans add column if not exists per_development boolean not null default false;

update public.billing_plans set
  name = 'Proyecto',
  blurb = 'One project with prices, unit grid and layouts. Enquiries reach your WhatsApp the moment they arrive, plus a monthly report.',
  price_month_cents = 14900, price_year_cents = 149000,
  max_listings = null, max_developments = null, max_seats = 5,
  credits = '[{"product":"featured","kind":"development","days":7,"count":1}]',
  trial_days = 14, per_development = true, sort = 30
where id = 'developer';

update public.billing_plans set
  name = 'Proyecto Pro',
  blurb = 'Everything in Proyecto, plus a featured project all month, a homepage spot and news to everyone who follows the project.',
  price_month_cents = 34900, price_year_cents = 349000,
  max_listings = null, max_developments = null, max_seats = null,
  credits = '[{"product":"featured","kind":"development","days":30,"count":1},{"product":"homepage","kind":"listing","days":7,"count":1}]',
  trial_days = 14, per_development = true, sort = 40
where id = 'developer_plus';

insert into public.billing_plans
  (id, audience, name, blurb, price_month_cents, price_year_cents, max_listings, max_developments, max_seats, credits, trial_days, sort, active, per_development)
values
  ('developer_ventas', 'developer', 'Hogarli Ventas',
   'Hogarli runs sales for the project: lead handling, viewings, reports. Six months minimum, set up by our team.',
   99000, 0, null, null, null,
   '[{"product":"featured","kind":"development","days":30,"count":1},{"product":"homepage","kind":"listing","days":30,"count":1}]',
   0, 50, false, true)
on conflict (id) do nothing;
