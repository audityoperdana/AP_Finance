-- =====================================================================
-- Catat transaksi lewat WhatsApp. Aman dijalankan ulang.
--
-- Tabel hanya bisa DIBACA pemiliknya lewat aplikasi. Semua penulisan lewat
-- fungsi di bawah. Fungsi wa_* hanya untuk server (service_role): webhook
-- WhatsApp tidak punya sesi login, jadi server memastikan dulu nomor
-- pengirim, lalu fungsi mencatat atas nama anggota pemilik nomor itu.
-- =====================================================================

create table if not exists public.whatsapp_links (
  user_id            uuid primary key references auth.users(id) on delete cascade,
  wa_id              text unique,             -- nomor telepon (bisa kosong bila pengguna memakai username WhatsApp)
  wa_user_id         text unique,             -- ID pengguna WhatsApp (BSUID)
  default_account_id uuid references public.accounts(id) on delete set null,
  link_code          text unique,
  code_expires_at    timestamptz,
  linked_at          timestamptz,
  pending            jsonb,                   -- transaksi yang menunggu jawaban kategori
  last_txn_ids       uuid[] not null default '{}',   -- untuk perintah "batal"
  created_at         timestamptz not null default now()
);

-- Meta bisa mengirim pesan yang sama lebih dari sekali: satu id pesan diproses sekali.
create table if not exists public.whatsapp_events (
  message_id  text primary key,
  received_at timestamptz not null default now()
);

alter table public.whatsapp_links  enable row level security;
alter table public.whatsapp_events enable row level security;   -- tanpa policy: hanya server

drop policy if exists whatsapp_links_select on public.whatsapp_links;
create policy whatsapp_links_select on public.whatsapp_links for select using (user_id = auth.uid());

revoke all on public.whatsapp_links, public.whatsapp_events from anon, authenticated;
grant select on public.whatsapp_links to authenticated;
grant select, insert, update, delete on public.whatsapp_links, public.whatsapp_events to service_role;
grant select on public.family_members, public.accounts, public.categories, public.transactions to service_role;

-- --------------------------------------------------------------------- Dipakai aplikasi (pengguna login)

-- Buat kode sekali pakai (8 karakter, berlaku 15 menit) dan pilih akun bawaan.
create or replace function public.whatsapp_create_code(p_account_id uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 32 huruf, tanpa I/O/0/1
  bytes bytea := gen_random_bytes(8);
  code text := '';
begin
  if not exists (select 1 from accounts where id = p_account_id and family_id = my_family_id() and archived_at is null) then
    raise exception 'Akun tidak ditemukan di keluarga ini';
  end if;
  for i in 0..7 loop
    code := code || substr(alphabet, get_byte(bytes, i) % 32 + 1, 1);
  end loop;
  insert into whatsapp_links (user_id, default_account_id, link_code, code_expires_at)
  values (auth.uid(), p_account_id, code, now() + interval '15 minutes')
  on conflict (user_id) do update
    set default_account_id = excluded.default_account_id, link_code = excluded.link_code, code_expires_at = excluded.code_expires_at;
  return code;
end $$;

create or replace function public.whatsapp_set_account(p_account_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from accounts where id = p_account_id and family_id = my_family_id() and archived_at is null) then
    raise exception 'Akun tidak ditemukan di keluarga ini';
  end if;
  update whatsapp_links set default_account_id = p_account_id where user_id = auth.uid();
end $$;

create or replace function public.whatsapp_unlink()
returns void language sql security definer set search_path = public as $$
  delete from whatsapp_links where user_id = auth.uid();
$$;

-- --------------------------------------------------------------------- Dipakai server saja

-- Tukar kode dengan nomor pengirim. Mengembalikan user_id, atau null bila kode salah/kedaluwarsa.
create or replace function public.wa_claim_code(p_code text, p_wa_id text, p_wa_user_id text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
begin
  select user_id into uid from whatsapp_links
  where link_code = upper(p_code) and code_expires_at > now() for update;
  if uid is null or (p_wa_id is null and p_wa_user_id is null) then return null; end if;
  -- Satu nomor hanya untuk satu anggota: tautan lama nomor ini dilepas.
  delete from whatsapp_links where user_id <> uid and (wa_id = p_wa_id or wa_user_id = p_wa_user_id);
  update whatsapp_links
  set wa_id = p_wa_id, wa_user_id = p_wa_user_id, linked_at = now(), link_code = null, code_expires_at = null,
      pending = null, last_txn_ids = '{}'
  where user_id = uid;
  return uid;
end $$;

-- Simpan transaksi atas nama anggota. auth.uid() diisi untuk transaksi database ini saja,
-- supaya pencatat dan riwayat perubahan menampilkan orang yang benar.
create or replace function public.wa_record(p_user_id uuid, p_rows jsonb)
returns setof public.transactions language plpgsql security definer set search_path = public as $$
declare
  fid uuid;
  ids uuid[];
begin
  select family_id into fid from family_members where user_id = p_user_id;
  if fid is null then raise exception 'Bukan anggota keluarga'; end if;
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);

  insert into transactions (family_id, type, occurred_on, amount, account_id, category_id, description, paid_by, created_by, client_request_id)
  select fid, r.type::txn_type, r.occurred_on, r.amount, r.account_id, r.category_id, left(r.description, 280), p_user_id, p_user_id, r.client_request_id
  from jsonb_to_recordset(p_rows) as r(type text, occurred_on date, amount bigint, account_id uuid, category_id uuid, description text, client_request_id uuid)
  where r.type in ('income', 'expense')
  on conflict (family_id, client_request_id) do nothing;

  -- Dibaca ulang dari id permintaan, jadi pengiriman ulang pesan yang sama tetap mengembalikan catatannya.
  select coalesce(array_agg(t.id), '{}') into ids from transactions t
  where t.family_id = fid and t.client_request_id in (select (e ->> 'client_request_id')::uuid from jsonb_array_elements(p_rows) e);

  update whatsapp_links set last_txn_ids = ids where user_id = p_user_id;
  return query select * from transactions where id = any(ids);
end $$;

-- Batalkan catatan WhatsApp terakhir (tetap ada di riwayat, tidak dihapus).
create or replace function public.wa_cancel_last(p_user_id uuid)
returns setof public.transactions language plpgsql security definer set search_path = public as $$
declare
  fid uuid;
  ids uuid[];
begin
  select family_id into fid from family_members where user_id = p_user_id;
  if fid is null then raise exception 'Bukan anggota keluarga'; end if;
  select last_txn_ids into ids from whatsapp_links where user_id = p_user_id for update;
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  update whatsapp_links set last_txn_ids = '{}' where user_id = p_user_id;
  return query
    update transactions set status = 'cancelled', cancel_reason = 'Dibatalkan lewat WhatsApp'
    where id = any(ids) and family_id = fid and status = 'confirmed'
    returning *;
end $$;

revoke execute on function public.whatsapp_create_code(uuid), public.whatsapp_set_account(uuid), public.whatsapp_unlink() from public, anon;
grant  execute on function public.whatsapp_create_code(uuid), public.whatsapp_set_account(uuid), public.whatsapp_unlink() to authenticated;
revoke execute on function public.wa_claim_code(text, text, text), public.wa_record(uuid, jsonb), public.wa_cancel_last(uuid) from public, anon, authenticated;
grant  execute on function public.wa_claim_code(text, text, text), public.wa_record(uuid, jsonb), public.wa_cancel_last(uuid) to service_role;
