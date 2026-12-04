-- 0091: own phone and WhatsApp for a project's sales office.
-- Empty: the project page keeps showing the phone and WhatsApp of the agent who owns the project.
alter table public.developments
  add column if not exists sales_phone text not null default '',
  add column if not exists sales_whatsapp text not null default '';
