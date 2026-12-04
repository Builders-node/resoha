-- 0092: a person from the project's team as the sales office contact.
-- When it is set, "Sales office contacts" on the project page shows this person's name, photo, phone and WhatsApp.
-- If that person's profile is deleted, the project falls back to its own sales phone or the owner's contacts.
alter table public.developments
  add column if not exists sales_contact_id uuid references public.profiles(id) on delete set null;
