-- =====================================================================
-- Tahap 2: Tagihan rutin, cicilan (kartu kredit, paylater, pinjaman),
-- dan daftar keinginan (wishlist). Aman dijalankan ulang.
-- =====================================================================

do $$ begin
  create type public.bill_kind as enum ('household', 'subscription', 'other', 'credit_card', 'paylater', 'instalment');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.wish_status as enum ('wanted', 'purchased');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Tagihan & cicilan
--   household/subscription/other  -> bagian "Tagihan rutin"
--   credit_card/paylater/instalment -> bagian "Cicilan & kartu"
-- ---------------------------------------------------------------------
create table if not exists public.bills (
  id                uuid primary key default gen_random_uuid(),
  family_id         uuid not null references public.families(id) on delete cascade,
  kind              public.bill_kind not null,
  name              text not null check (char_length(name) between 1 and 80),
  provider          text check (char_length(provider) <= 80),
  amount            bigint not null check (amount > 0 and amount < 1000000000000000), -- perkiraan per bulan
  due_day           smallint not null check (due_day between 1 and 31),
  start_month       date not null default date_trunc('month', (now() at time zone 'Asia/Jakarta'))::date check (extract(day from start_month) = 1),
  total_instalments smallint check (total_instalments between 1 and 600), -- null = berulang tanpa akhir
  category_id       uuid references public.categories(id) on delete set null,      -- kategori pengeluaran saat dibayar
  liability_account_id uuid references public.accounts(id) on delete set null,     -- kartu kredit/pinjaman: dibayar sebagai transfer
  pay_from_account_id  uuid references public.accounts(id) on delete set null,     -- akun pembayar bawaan
  notes             text check (char_length(notes) <= 280),
  archived_at       timestamptz,
  created_by        uuid not null default auth.uid() references auth.users(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists bills_family_idx on public.bills (family_id) where archived_at is null;

create table if not exists public.bill_payments (
  id             uuid primary key default gen_random_uuid(),
  family_id      uuid not null references public.families(id) on delete cascade,
  bill_id        uuid not null references public.bills(id) on delete cascade,
  period         date not null check (extract(day from period) = 1), -- bulan tagihan
  amount         bigint not null check (amount > 0 and amount < 1000000000000000),
  paid_on        date not null,
  transaction_id uuid references public.transactions(id) on delete set null,
  created_by     uuid not null default auth.uid() references auth.users(id),
  created_at     timestamptz not null default now(),
  unique (bill_id, period)
);
create index if not exists bill_payments_period_idx on public.bill_payments (family_id, period);

-- Validasi: akun/kategori milik keluarga yang sama
create or replace function public.validate_bill()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.category_id is not null and not exists (select 1 from categories where id = new.category_id and family_id = new.family_id and kind = 'expense') then
    raise exception 'Kategori pengeluaran tidak ditemukan di keluarga ini';
  end if;
  if new.liability_account_id is not null and not exists (select 1 from accounts where id = new.liability_account_id and family_id = new.family_id and kind in ('credit_card','loan')) then
    raise exception 'Akun utang tidak ditemukan di keluarga ini';
  end if;
  if new.pay_from_account_id is not null and not exists (select 1 from accounts where id = new.pay_from_account_id and family_id = new.family_id) then
    raise exception 'Akun pembayar tidak ditemukan di keluarga ini';
  end if;
  if tg_op = 'UPDATE' then
    new.family_id := old.family_id; new.created_by := old.created_by; new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists bills_validate on public.bills;
create trigger bills_validate before insert or update on public.bills for each row execute function public.validate_bill();

create or replace function public.validate_bill_payment()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from bills where id = new.bill_id and family_id = new.family_id) then
    raise exception 'Tagihan tidak ditemukan di keluarga ini';
  end if;
  if new.transaction_id is not null and not exists (select 1 from transactions where id = new.transaction_id and family_id = new.family_id) then
    raise exception 'Transaksi tidak ditemukan di keluarga ini';
  end if;
  return new;
end $$;
drop trigger if exists bill_payments_validate on public.bill_payments;
create trigger bill_payments_validate before insert or update on public.bill_payments for each row execute function public.validate_bill_payment();

-- ---------------------------------------------------------------------
-- Wishlist
-- ---------------------------------------------------------------------
create table if not exists public.wishlist_items (
  id             uuid primary key default gen_random_uuid(),
  family_id      uuid not null references public.families(id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 120),
  url            text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
  price          bigint check (price is null or (price > 0 and price < 1000000000000000)),
  notes          text check (char_length(notes) <= 280),
  status         public.wish_status not null default 'wanted',
  purchased_at   timestamptz,
  transaction_id uuid references public.transactions(id) on delete set null,
  created_by     uuid not null default auth.uid() references auth.users(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists wishlist_family_idx on public.wishlist_items (family_id, status);

create or replace function public.validate_wish()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.transaction_id is not null and not exists (select 1 from transactions where id = new.transaction_id and family_id = new.family_id) then
    raise exception 'Transaksi tidak ditemukan di keluarga ini';
  end if;
  if tg_op = 'UPDATE' then
    new.family_id := old.family_id; new.created_by := old.created_by; new.created_at := old.created_at;
  end if;
  new.purchased_at := case when new.status = 'purchased' then coalesce(new.purchased_at, now()) else null end;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists wishlist_validate on public.wishlist_items;
create trigger wishlist_validate before insert or update on public.wishlist_items for each row execute function public.validate_wish();

-- ---------------------------------------------------------------------
-- Audit, RLS, hak akses, realtime
-- ---------------------------------------------------------------------
drop trigger if exists audit_bills on public.bills;
create trigger audit_bills after insert or update or delete on public.bills for each row execute function public.write_audit();
drop trigger if exists audit_bill_payments on public.bill_payments;
create trigger audit_bill_payments after insert or update or delete on public.bill_payments for each row execute function public.write_audit();

alter table public.bills enable row level security;
alter table public.bill_payments enable row level security;
alter table public.wishlist_items enable row level security;

drop policy if exists bills_select on public.bills;
drop policy if exists bills_insert on public.bills;
drop policy if exists bills_update on public.bills;
drop policy if exists bills_delete on public.bills;
create policy bills_select on public.bills for select using (public.is_family_member(family_id));
create policy bills_insert on public.bills for insert with check (public.is_family_admin(family_id));
create policy bills_update on public.bills for update using (public.is_family_admin(family_id)) with check (public.is_family_admin(family_id));
create policy bills_delete on public.bills for delete using (public.is_family_admin(family_id));

-- Siapa pun di keluarga boleh menandai tagihan sudah dibayar
drop policy if exists bill_payments_select on public.bill_payments;
drop policy if exists bill_payments_insert on public.bill_payments;
drop policy if exists bill_payments_delete on public.bill_payments;
create policy bill_payments_select on public.bill_payments for select using (public.is_family_member(family_id));
create policy bill_payments_insert on public.bill_payments for insert with check (public.is_family_member(family_id));
create policy bill_payments_delete on public.bill_payments for delete using (public.is_family_member(family_id));

drop policy if exists wishlist_select on public.wishlist_items;
drop policy if exists wishlist_insert on public.wishlist_items;
drop policy if exists wishlist_update on public.wishlist_items;
drop policy if exists wishlist_delete on public.wishlist_items;
create policy wishlist_select on public.wishlist_items for select using (public.is_family_member(family_id));
create policy wishlist_insert on public.wishlist_items for insert with check (public.is_family_member(family_id));
create policy wishlist_update on public.wishlist_items for update using (public.is_family_member(family_id)) with check (public.is_family_member(family_id));
create policy wishlist_delete on public.wishlist_items for delete using (public.is_family_member(family_id));

revoke all on public.bills, public.bill_payments, public.wishlist_items from anon;
grant select, insert, update, delete on public.bills, public.bill_payments, public.wishlist_items to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.bills, public.bill_payments, public.wishlist_items;
exception when duplicate_object then null; when undefined_object then null; end $$;
