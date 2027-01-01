-- =====================================================================
-- Kartu bank, langganan, pustaka logo, dan pengingat H-7/H-3/H-1.
-- Aman dijalankan ulang. Perlu file 20261213000000_bills_wishlist.sql lebih dulu.
-- =====================================================================

-- --------------------------------------------------------------------- Kartu
-- Hanya 4 digit terakhir yang disimpan. Nomor kartu/rekening lengkap, PIN, dan CVV tidak pernah diminta.
alter table public.accounts
  add column if not exists brand        text check (brand ~ '^[a-z0-9-]{1,60}$'),
  add column if not exists last4        text check (last4 ~ '^[0-9]{4}$'),
  add column if not exists card_network text check (card_network in ('visa', 'mastercard', 'gpn', 'jcb')),
  add column if not exists card_theme   text check (card_theme ~ '^[a-z]{1,20}$');

-- Kolom baru harus di urutan paling belakang agar "create or replace" diterima.
create or replace view public.account_balances with (security_invoker = true) as
with moves as (
  select account_id, case when type = 'income' then amount else -amount end as delta
  from public.transactions where status = 'confirmed'
  union all
  select to_account_id, amount from public.transactions where status = 'confirmed' and type = 'transfer'
)
select a.id, a.family_id, a.name, a.kind, a.is_liability, a.credit_limit, a.owner_user_id, a.archived_at,
       a.opening_balance, a.opening_balance + coalesce(sum(m.delta), 0)::bigint as balance,
       a.brand, a.last4, a.card_network, a.card_theme
from public.accounts a
left join moves m on m.account_id = a.id
group by a.id;

-- --------------------------------------------------------------------- Langganan
-- Langganan tahunan jatuh tempo di bulan start_month setiap tahun.
alter table public.bills
  add column if not exists brand        text check (brand ~ '^[a-z0-9-]{1,60}$'),
  add column if not exists frequency    text not null default 'monthly' check (frequency in ('monthly', 'yearly')),
  add column if not exists paused_at    timestamptz,
  add column if not exists active_from  date;   -- tanggal dilanjutkan: tagihan sebelum ini tidak dianggap terlambat

-- --------------------------------------------------------------------- Logo milik keluarga
create table if not exists public.brands (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  slug        text not null check (slug ~ '^[a-z0-9-]{1,60}$'),
  name        text not null check (char_length(name) between 1 and 60),
  kind        text not null check (kind in ('bank', 'wallet', 'app')),
  -- Gambar kecil yang sudah diperkecil di perangkat (bukan SVG, supaya tidak bisa membawa skrip)
  logo        text check (char_length(logo) <= 90000 and logo ~ '^data:image/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$'),
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now(),
  unique (family_id, slug)
);
alter table public.brands enable row level security;
drop policy if exists brands_select on public.brands;
drop policy if exists brands_insert on public.brands;
drop policy if exists brands_update on public.brands;
drop policy if exists brands_delete on public.brands;
create policy brands_select on public.brands for select using (public.is_family_member(family_id));
create policy brands_insert on public.brands for insert with check (public.is_family_admin(family_id));
create policy brands_update on public.brands for update using (public.is_family_admin(family_id)) with check (public.is_family_admin(family_id));
create policy brands_delete on public.brands for delete using (public.is_family_admin(family_id));

-- --------------------------------------------------------------------- Pengingat
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh      text not null check (char_length(p256dh) <= 200),
  auth        text not null check (char_length(auth) <= 100),
  created_at  timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Kunci pengirim notifikasi (dibuat sendiri oleh server) dan catatan yang sudah dikirim. Tanpa policy: hanya server.
create table if not exists public.push_keys (
  id          boolean primary key default true check (id),
  public_key  text not null,
  private_key text not null
);
create table if not exists public.reminder_log (
  bill_id     uuid not null references public.bills(id) on delete cascade,
  due_date    date not null,
  days_before smallint not null,
  sent_at     timestamptz not null default now(),
  primary key (bill_id, due_date, days_before)      -- satu pengingat hanya terkirim sekali
);
alter table public.push_keys enable row level security;
alter table public.reminder_log enable row level security;

-- --------------------------------------------------------------------- Hak akses & realtime
revoke all on public.brands, public.push_subscriptions, public.push_keys, public.reminder_log from anon, authenticated;
grant select, insert, update, delete on public.brands, public.push_subscriptions to authenticated;
grant select on public.bills, public.bill_payments, public.family_members to service_role;
grant select, insert, update, delete on public.push_subscriptions, public.push_keys, public.reminder_log to service_role;

do $$ begin
  alter publication supabase_realtime add table public.brands;
exception when duplicate_object then null; when undefined_object then null; end $$;
