-- =====================================================================
-- Keuangan Keluarga: skema awal (Fase 1)
-- Semua nominal dalam rupiah utuh (bigint). Tidak ada data dummy.
-- =====================================================================
create extension if not exists pgcrypto;

create type public.member_role   as enum ('admin', 'member');
create type public.account_kind  as enum ('cash', 'bank', 'e_wallet', 'savings', 'credit_card', 'loan');
create type public.category_kind as enum ('income', 'expense');
create type public.txn_type      as enum ('income', 'expense', 'transfer');
create type public.txn_status    as enum ('confirmed', 'cancelled');

-- ---------------------------------------------------------------------
-- Keluarga & anggota
-- ---------------------------------------------------------------------
create table public.families (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  created_by  uuid not null references auth.users(id),
  created_at  timestamptz not null default now()
);

create table public.family_members (
  family_id    uuid not null references public.families(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         public.member_role not null default 'member',
  display_name text not null check (char_length(display_name) between 1 and 60),
  joined_at    timestamptz not null default now(),
  primary key (family_id, user_id),
  unique (user_id)               -- satu pengguna = satu keluarga
);

create table public.family_invites (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  email       text not null check (email = lower(email)),
  role        public.member_role not null default 'member',
  invited_by  uuid not null references auth.users(id),
  accepted_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (family_id, email)
);

-- Helper RLS (security definer agar tidak rekursif terhadap RLS family_members)
create or replace function public.is_family_member(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members where family_id = fid and user_id = auth.uid());
$$;

create or replace function public.is_family_admin(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members where family_id = fid and user_id = auth.uid() and role = 'admin');
$$;

create or replace function public.my_family_id()
returns uuid language sql stable security definer set search_path = public as $$
  select family_id from family_members where user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- Akun (kas, bank, e-wallet, tabungan) dan kewajiban (kartu kredit, pinjaman)
-- Saldo disimpan bertanda dari sudut pandang keluarga:
--   aset  -> positif, kewajiban (utang) -> negatif.
-- ---------------------------------------------------------------------
create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  family_id       uuid not null references public.families(id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 60),
  kind            public.account_kind not null,
  is_liability    boolean generated always as (kind in ('credit_card', 'loan')) stored,
  opening_balance bigint not null default 0,
  opening_date    date not null default (now() at time zone 'Asia/Jakarta')::date,
  credit_limit    bigint check (credit_limit is null or credit_limit >= 0),
  owner_user_id   uuid references auth.users(id),     -- null = milik bersama
  archived_at     timestamptz,
  created_by      uuid not null default auth.uid() references auth.users(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (family_id, name),
  check ((kind in ('credit_card','loan') and opening_balance <= 0) or (kind not in ('credit_card','loan')))
);

-- ---------------------------------------------------------------------
-- Kategori (diarsipkan, tidak dihapus, agar histori tetap utuh)
-- ---------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  kind        public.category_kind not null,
  group_name  text not null,
  name        text not null check (char_length(name) between 1 and 60),
  is_system   boolean not null default false,
  sort_order  int not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (family_id, kind, name)
);

-- ---------------------------------------------------------------------
-- Transaksi
-- ---------------------------------------------------------------------
create table public.transactions (
  id                uuid primary key default gen_random_uuid(),
  family_id         uuid not null references public.families(id) on delete cascade,
  type              public.txn_type not null,
  status            public.txn_status not null default 'confirmed',
  occurred_on       date not null,
  amount            bigint not null check (amount > 0 and amount < 1000000000000000),
  account_id        uuid not null references public.accounts(id),
  to_account_id     uuid references public.accounts(id),
  category_id       uuid references public.categories(id),
  payment_method    text check (payment_method in ('cash','debit','credit_card','transfer','e_wallet','qris','other')),
  description       text check (char_length(description) <= 280),
  paid_by           uuid references auth.users(id),
  created_by        uuid not null default auth.uid() references auth.users(id),
  client_request_id uuid not null,
  cancelled_at      timestamptz,
  cancelled_by      uuid references auth.users(id),
  cancel_reason     text check (char_length(cancel_reason) <= 200),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (family_id, client_request_id),   -- cegah kirim ganda
  check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id and category_id is null)
    or (type in ('income','expense') and to_account_id is null and category_id is not null)
  )
);

create index transactions_family_date_idx on public.transactions (family_id, occurred_on desc);
create index transactions_account_idx      on public.transactions (account_id);
create index transactions_to_account_idx   on public.transactions (to_account_id);
create index transactions_category_idx     on public.transactions (category_id);

-- Validasi lintas tabel: akun/kategori harus milik keluarga yang sama & jenis kategori cocok
create or replace function public.validate_transaction()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_kind category_kind;
begin
  if not exists (select 1 from accounts where id = new.account_id and family_id = new.family_id) then
    raise exception 'Akun tidak ditemukan di keluarga ini';
  end if;
  if new.to_account_id is not null and not exists (select 1 from accounts where id = new.to_account_id and family_id = new.family_id) then
    raise exception 'Akun tujuan tidak ditemukan di keluarga ini';
  end if;
  if new.category_id is not null then
    select kind into v_kind from categories where id = new.category_id and family_id = new.family_id;
    if v_kind is null then
      raise exception 'Kategori tidak ditemukan di keluarga ini';
    end if;
    if v_kind::text <> new.type::text then
      raise exception 'Jenis kategori tidak sesuai dengan jenis transaksi';
    end if;
  end if;
  if new.paid_by is not null and not exists (select 1 from family_members where family_id = new.family_id and user_id = new.paid_by) then
    raise exception 'Pembayar bukan anggota keluarga';
  end if;
  if tg_op = 'UPDATE' then
    -- Kolom pencatat tidak boleh diubah
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.family_id  := old.family_id;
    new.client_request_id := old.client_request_id;
    if new.status = 'cancelled' and old.status = 'confirmed' then
      new.cancelled_at := now();
      new.cancelled_by := auth.uid();
    elsif new.status = 'confirmed' then
      new.cancelled_at := null; new.cancelled_by := null; new.cancel_reason := null;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger transactions_validate
  before insert or update on public.transactions
  for each row execute function public.validate_transaction();

-- ---------------------------------------------------------------------
-- Anggaran bulanan (snapshot per bulan)
-- ---------------------------------------------------------------------
create table public.budgets (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families(id) on delete cascade,
  month        date not null check (extract(day from month) = 1),
  total_amount bigint not null default 0 check (total_amount >= 0),
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (family_id, month)
);

create table public.budget_lines (
  id          uuid primary key default gen_random_uuid(),
  budget_id   uuid not null references public.budgets(id) on delete cascade,
  family_id   uuid not null references public.families(id) on delete cascade,
  category_id uuid not null references public.categories(id),
  amount      bigint not null check (amount >= 0),
  updated_at  timestamptz not null default now(),
  unique (budget_id, category_id)
);

-- ---------------------------------------------------------------------
-- Log audit (hanya ditulis oleh trigger)
-- ---------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  family_id   uuid not null references public.families(id) on delete cascade,
  table_name  text not null,
  row_id      uuid not null,
  action      text not null,
  changed_by  uuid,
  changed_at  timestamptz not null default now(),
  old_data    jsonb,
  new_data    jsonb
);
create index audit_log_row_idx on public.audit_log (table_name, row_id, changed_at desc);

create or replace function public.write_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_action text := lower(tg_op);
begin
  if tg_table_name = 'transactions' and tg_op = 'UPDATE' then
    if old.status = 'confirmed' and new.status = 'cancelled' then v_action := 'cancel';
    elsif old.status = 'cancelled' and new.status = 'confirmed' then v_action := 'restore';
    end if;
  end if;
  insert into audit_log (family_id, table_name, row_id, action, changed_by, old_data, new_data)
  values (
    coalesce(new.family_id, old.family_id), tg_table_name, coalesce(new.id, old.id), v_action, auth.uid(),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create trigger audit_transactions after insert or update or delete on public.transactions for each row execute function public.write_audit();
create trigger audit_accounts     after insert or update or delete on public.accounts     for each row execute function public.write_audit();
create trigger audit_categories   after insert or update or delete on public.categories   for each row execute function public.write_audit();
create trigger audit_budgets      after insert or update or delete on public.budgets      for each row execute function public.write_audit();
create trigger audit_budget_lines after insert or update or delete on public.budget_lines for each row execute function public.write_audit();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger accounts_touch     before update on public.accounts     for each row execute function public.touch_updated_at();
create trigger budgets_touch      before update on public.budgets      for each row execute function public.touch_updated_at();
create trigger budget_lines_touch before update on public.budget_lines for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.families       enable row level security;
alter table public.family_members enable row level security;
alter table public.family_invites enable row level security;
alter table public.accounts       enable row level security;
alter table public.categories     enable row level security;
alter table public.transactions   enable row level security;
alter table public.budgets        enable row level security;
alter table public.budget_lines   enable row level security;
alter table public.audit_log      enable row level security;

create policy families_select on public.families for select using (public.is_family_member(id));
create policy families_update on public.families for update using (public.is_family_admin(id)) with check (public.is_family_admin(id));

create policy members_select on public.family_members for select using (public.is_family_member(family_id));
create policy members_update_admin on public.family_members for update using (public.is_family_admin(family_id)) with check (public.is_family_admin(family_id));
create policy members_delete_admin on public.family_members for delete using (public.is_family_admin(family_id) and user_id <> auth.uid());

create policy invites_admin_all on public.family_invites for all using (public.is_family_admin(family_id)) with check (public.is_family_admin(family_id));

-- Akun & kategori & anggaran: semua anggota boleh lihat; admin mengelola
create policy accounts_select on public.accounts for select using (public.is_family_member(family_id));
create policy accounts_write  on public.accounts for insert with check (public.is_family_admin(family_id));
create policy accounts_update on public.accounts for update using (public.is_family_admin(family_id)) with check (public.is_family_admin(family_id));

create policy categories_select on public.categories for select using (public.is_family_member(family_id));
create policy categories_insert on public.categories for insert with check (public.is_family_member(family_id));
create policy categories_update on public.categories for update using (public.is_family_admin(family_id)) with check (public.is_family_admin(family_id));

create policy budgets_select on public.budgets for select using (public.is_family_member(family_id));
create policy budgets_insert on public.budgets for insert with check (public.is_family_admin(family_id));
create policy budgets_update on public.budgets for update using (public.is_family_admin(family_id)) with check (public.is_family_admin(family_id));
create policy budget_lines_select on public.budget_lines for select using (public.is_family_member(family_id));
create policy budget_lines_insert on public.budget_lines for insert with check (public.is_family_admin(family_id));
create policy budget_lines_update on public.budget_lines for update using (public.is_family_admin(family_id)) with check (public.is_family_admin(family_id));
create policy budget_lines_delete on public.budget_lines for delete using (public.is_family_admin(family_id));

-- Transaksi: semua anggota boleh mencatat & mengoreksi; tidak ada DELETE (gunakan pembatalan)
create policy txn_select on public.transactions for select using (public.is_family_member(family_id));
create policy txn_insert on public.transactions for insert with check (public.is_family_member(family_id) and created_by = auth.uid());
create policy txn_update on public.transactions for update using (public.is_family_member(family_id)) with check (public.is_family_member(family_id));

create policy audit_select on public.audit_log for select using (public.is_family_member(family_id));

-- ---------------------------------------------------------------------
-- View perhitungan (security_invoker => RLS tetap berlaku)
-- Hanya transaksi berstatus 'confirmed' yang dihitung.
-- ---------------------------------------------------------------------
create view public.account_balances with (security_invoker = true) as
with moves as (
  select account_id, case when type = 'income' then amount else -amount end as delta
  from public.transactions where status = 'confirmed'
  union all
  select to_account_id, amount from public.transactions where status = 'confirmed' and type = 'transfer'
)
select a.id, a.family_id, a.name, a.kind, a.is_liability, a.credit_limit, a.owner_user_id, a.archived_at,
       a.opening_balance, a.opening_balance + coalesce(sum(m.delta), 0)::bigint as balance
from public.accounts a
left join moves m on m.account_id = a.id
group by a.id;

-- Ringkasan bulanan: transfer TIDAK dihitung sebagai pemasukan/pengeluaran
create view public.monthly_summary with (security_invoker = true) as
select family_id,
       date_trunc('month', occurred_on)::date as month,
       coalesce(sum(amount) filter (where type = 'income'), 0)::bigint  as income,
       coalesce(sum(amount) filter (where type = 'expense'), 0)::bigint as expense,
       count(*) filter (where type <> 'transfer') as txn_count
from public.transactions
where status = 'confirmed'
group by family_id, date_trunc('month', occurred_on);

create view public.monthly_category_totals with (security_invoker = true) as
select t.family_id, date_trunc('month', t.occurred_on)::date as month, t.type, t.category_id,
       c.name as category_name, c.group_name, sum(t.amount)::bigint as total, count(*) as txn_count
from public.transactions t
join public.categories c on c.id = t.category_id
where t.status = 'confirmed' and t.type in ('income','expense')
group by t.family_id, date_trunc('month', t.occurred_on), t.type, t.category_id, c.name, c.group_name;

create view public.budget_progress with (security_invoker = true) as
select bl.id, bl.family_id, b.month, bl.category_id, c.name as category_name, c.group_name,
       bl.amount as budget,
       coalesce((select sum(t.amount) from public.transactions t
                 where t.family_id = bl.family_id and t.category_id = bl.category_id
                   and t.status = 'confirmed' and t.type = 'expense'
                   and t.occurred_on >= b.month and t.occurred_on < (b.month + interval '1 month')), 0)::bigint as spent
from public.budget_lines bl
join public.budgets b on b.id = bl.budget_id
join public.categories c on c.id = bl.category_id;

-- ---------------------------------------------------------------------
-- Fungsi onboarding
-- ---------------------------------------------------------------------
create or replace function public.seed_default_categories(fid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  rec record;
  i int := 0;
begin
  for rec in
    select * from (values
      ('income','Pemasukan','Gaji'),
      ('income','Pemasukan','Pendapatan Usaha'),
      ('income','Pemasukan','Freelance'),
      ('income','Pemasukan','Hasil Investasi'),
      ('income','Pemasukan','Bonus'),
      ('income','Pemasukan','Pemasukan Lainnya'),
      ('expense','Rumah Tangga','Belanja Dapur'),
      ('expense','Rumah Tangga','Listrik'),
      ('expense','Rumah Tangga','Air'),
      ('expense','Rumah Tangga','Internet'),
      ('expense','Rumah Tangga','Perlengkapan Rumah'),
      ('expense','Rumah Tangga','ART / Asisten Rumah Tangga'),
      ('expense','Rumah Tangga','Perbaikan & Perawatan'),
      ('expense','Keluarga & Gaya Hidup','Makan di Luar'),
      ('expense','Keluarga & Gaya Hidup','Hiburan'),
      ('expense','Keluarga & Gaya Hidup','Belanja'),
      ('expense','Keluarga & Gaya Hidup','Aktivitas Keluarga'),
      ('expense','Keluarga & Gaya Hidup','Liburan / Wisata'),
      ('expense','Anak','Biaya Sekolah'),
      ('expense','Anak','Les / Bimbel'),
      ('expense','Anak','Buku & Alat Tulis'),
      ('expense','Anak','Ekstrakurikuler'),
      ('expense','Anak','Uang Saku'),
      ('expense','Anak','Kesehatan Anak'),
      ('expense','Transportasi','Bensin'),
      ('expense','Transportasi','Parkir'),
      ('expense','Transportasi','Tol'),
      ('expense','Transportasi','Servis Kendaraan'),
      ('expense','Transportasi','Transportasi Umum'),
      ('expense','Pribadi','Belanja Pribadi'),
      ('expense','Pribadi','Pakaian'),
      ('expense','Pribadi','Perawatan Diri'),
      ('expense','Pribadi','Hobi'),
      ('expense','Kewajiban Keuangan','Cicilan Rumah / KPR'),
      ('expense','Kewajiban Keuangan','Cicilan Kendaraan'),
      ('expense','Kewajiban Keuangan','Asuransi'),
      ('expense','Kewajiban Keuangan','Bunga & Biaya Kartu Kredit'),
      ('expense','Kewajiban Keuangan','Cicilan Pinjaman'),
      ('expense','Kewajiban Keuangan','Pajak')
    ) as v(kind, group_name, name)
  loop
    i := i + 1;
    insert into categories (family_id, kind, group_name, name, is_system, sort_order)
    values (fid, rec.kind::category_kind, rec.group_name, rec.name, true, i)
    on conflict do nothing;
  end loop;
end $$;

create or replace function public.create_family(p_family_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  fid uuid;
begin
  if auth.uid() is null then raise exception 'Harus masuk terlebih dahulu'; end if;
  if exists (select 1 from family_members where user_id = auth.uid()) then
    raise exception 'Anda sudah tergabung dalam sebuah keluarga';
  end if;
  insert into families (name, created_by) values (trim(p_family_name), auth.uid()) returning id into fid;
  insert into family_members (family_id, user_id, role, display_name) values (fid, auth.uid(), 'admin', trim(p_display_name));
  perform seed_default_categories(fid);
  return fid;
end $$;

create or replace function public.my_pending_invite()
returns table (invite_id uuid, family_name text, role member_role)
language sql stable security definer set search_path = public as $$
  select i.id, f.name, i.role
  from family_invites i join families f on f.id = i.family_id
  where i.accepted_at is null
    and i.email = lower(coalesce(auth.jwt() ->> 'email', ''))
    and not exists (select 1 from family_members where user_id = auth.uid())
  order by i.created_at desc limit 1;
$$;

create or replace function public.accept_invite(p_invite_id uuid, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  inv family_invites;
begin
  select * into inv from family_invites
  where id = p_invite_id and accepted_at is null
    and email = lower(coalesce(auth.jwt() ->> 'email', ''));
  if inv.id is null then raise exception 'Undangan tidak ditemukan atau sudah dipakai'; end if;
  if exists (select 1 from family_members where user_id = auth.uid()) then
    raise exception 'Anda sudah tergabung dalam sebuah keluarga';
  end if;
  insert into family_members (family_id, user_id, role, display_name) values (inv.family_id, auth.uid(), inv.role, trim(p_display_name));
  update family_invites set accepted_at = now() where id = inv.id;
  return inv.family_id;
end $$;

create or replace function public.update_my_display_name(p_display_name text)
returns void language sql security definer set search_path = public as $$
  update family_members set display_name = trim(p_display_name) where user_id = auth.uid();
$$;

revoke execute on function public.seed_default_categories(uuid) from public, anon, authenticated;
revoke execute on function public.create_family(text, text) from anon;
revoke execute on function public.accept_invite(uuid, text) from anon;
revoke execute on function public.my_pending_invite() from anon;
revoke execute on function public.update_my_display_name(text) from anon;

-- ---------------------------------------------------------------------
-- Realtime: sinkronisasi langsung antar perangkat suami & istri
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table public.transactions, public.accounts, public.budgets, public.budget_lines, public.categories;

-- ---------------------------------------------------------------------
-- Hak akses eksplisit (RLS tetap menyaring baris)
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on public.families, public.family_members, public.family_invites, public.accounts,
  public.categories, public.transactions, public.budgets, public.budget_lines to authenticated;
grant select on public.audit_log, public.account_balances, public.monthly_summary, public.monthly_category_totals, public.budget_progress to authenticated;
