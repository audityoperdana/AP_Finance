-- =====================================================================
-- Pencatatan otomatis dari notifikasi bank & e-wallet. Aman dijalankan ulang.
--
-- HP meneruskan notifikasi ke /api/notifikasi memakai kunci pribadi anggota.
-- Hanya sidik (sha256) kunci yang disimpan. Yang jelas langsung menjadi
-- transaksi; yang meragukan menunggu di notification_inbox.
-- Fungsi notif_save hanya untuk server (service_role).
-- =====================================================================

create table if not exists public.notification_keys (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  key_hash     text not null unique,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz                      -- kapan HP terakhir mengirim sesuatu
);

-- Aplikasi pengirim -> akun di sini, per anggota (BCA di HP suami bukan BCA di HP istri).
create table if not exists public.notification_sources (
  user_id    uuid not null references auth.users(id) on delete cascade,
  source     text not null check (char_length(source) between 1 and 80),
  account_id uuid references public.accounts(id) on delete set null,
  primary key (user_id, source)
);

create table if not exists public.notification_inbox (
  id             uuid primary key default gen_random_uuid(),
  family_id      uuid not null references public.families(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade,
  text_hash      text not null,
  source         text not null,
  body           text,                          -- hanya selama menunggu; dikosongkan setelah selesai
  type           public.txn_type not null,
  amount         bigint not null check (amount > 0),
  occurred_on    date not null,
  description    text,
  account_id     uuid references public.accounts(id) on delete set null,
  category_id    uuid references public.categories(id) on delete set null,
  reason         text check (reason in ('account', 'transfer', 'amount', 'duplicate')),
  status         text not null check (status in ('pending', 'recorded', 'dismissed')),
  transaction_id uuid references public.transactions(id) on delete set null,
  related_txn_id uuid references public.transactions(id) on delete set null,  -- calon pasangan transfer / calon dobel
  created_at     timestamptz not null default now()
);
create index if not exists notification_inbox_user_idx on public.notification_inbox (user_id, created_at desc);
create index if not exists notification_inbox_txn_idx on public.notification_inbox (transaction_id);

alter table public.notification_keys    enable row level security;
alter table public.notification_sources enable row level security;
alter table public.notification_inbox   enable row level security;

drop policy if exists notification_keys_select on public.notification_keys;
create policy notification_keys_select on public.notification_keys for select using (user_id = auth.uid());
drop policy if exists notification_sources_select on public.notification_sources;
create policy notification_sources_select on public.notification_sources for select using (user_id = auth.uid());
drop policy if exists notification_inbox_select on public.notification_inbox;
create policy notification_inbox_select on public.notification_inbox for select using (user_id = auth.uid());

revoke all on public.notification_keys, public.notification_sources, public.notification_inbox from anon, authenticated;
grant select (user_id, created_at, last_seen_at) on public.notification_keys to authenticated;
grant select on public.notification_sources, public.notification_inbox to authenticated;
grant select, insert, update, delete on public.notification_keys, public.notification_sources, public.notification_inbox to service_role;
grant select on public.family_members, public.accounts, public.categories, public.transactions to service_role;

-- --------------------------------------------------------------------- Dipakai aplikasi (pengguna login)

-- Buat kunci baru (kunci lama langsung mati). Kunci hanya dikembalikan sekali.
create or replace function public.notif_create_key()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  k text := 'kk_' || encode(gen_random_bytes(24), 'hex');
begin
  if my_family_id() is null then raise exception 'Anda belum tergabung dalam keluarga'; end if;
  insert into notification_keys (user_id, key_hash) values (auth.uid(), encode(sha256(k::bytea), 'hex'))
  on conflict (user_id) do update set key_hash = excluded.key_hash, created_at = now(), last_seen_at = null;
  return k;
end $$;

create or replace function public.notif_revoke_key()
returns void language sql security definer set search_path = public as $$
  delete from notification_keys where user_id = auth.uid();
$$;

create or replace function public.notif_set_source(p_source text, p_account_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from accounts where id = p_account_id and family_id = my_family_id() and archived_at is null) then
    raise exception 'Akun tidak ditemukan di keluarga ini';
  end if;
  update notification_sources set account_id = p_account_id where user_id = auth.uid() and source = p_source;
end $$;

-- Selesaikan satu notifikasi yang menunggu.
create or replace function public.notif_resolve(p_id uuid, p_type public.txn_type, p_account_id uuid, p_to_account_id uuid, p_category_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  n notification_inbox;
  tid uuid;
begin
  select * into n from notification_inbox where id = p_id and user_id = auth.uid() and family_id = my_family_id() and status = 'pending' for update;
  if n.id is null then raise exception 'Notifikasi ini sudah diselesaikan'; end if;

  if p_type = 'transfer' and n.reason = 'transfer' and n.related_txn_id is not null then
    -- Sisi satunya sudah telanjur tercatat sebagai pengeluaran/pemasukan: ubah catatan itu, jangan menambah baru.
    update transactions set type = 'transfer', account_id = p_account_id, to_account_id = p_to_account_id, category_id = null
    where id = n.related_txn_id and family_id = n.family_id and status = 'confirmed' and type <> 'transfer' and amount = n.amount
    returning id into tid;
  end if;
  if tid is null then
    insert into transactions (family_id, type, occurred_on, amount, account_id, to_account_id, category_id, description, paid_by, created_by, client_request_id)
    values (n.family_id, p_type, n.occurred_on, n.amount, p_account_id,
            case when p_type = 'transfer' then p_to_account_id end, case when p_type <> 'transfer' then p_category_id end,
            n.description, n.user_id, n.user_id, n.id)
    returning id into tid;
  end if;
  update notification_inbox set status = 'recorded', transaction_id = tid, body = null where id = n.id;

  -- Ingat akunnya untuk notifikasi berikutnya, bila memang itu yang ditanyakan.
  if n.reason = 'account' then
    update notification_sources
    set account_id = case when p_type = 'transfer' and n.type = 'income' then p_to_account_id else p_account_id end
    where user_id = n.user_id and source = n.source;
  end if;
  return tid;
end $$;

create or replace function public.notif_dismiss(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update notification_inbox set status = 'dismissed', body = null where id = p_id and user_id = auth.uid() and status = 'pending';
$$;

-- --------------------------------------------------------------------- Dipakai server saja

-- Simpan satu notifikasi yang sudah dibaca. Mengembalikan 'recorded', 'pending', 'dismissed', atau 'repeat'.
create or replace function public.notif_save(p_user_id uuid, p_hash text, p_source text, p_body text, p_row jsonb, p_reason text)
returns text language plpgsql security definer set search_path = public as $$
declare
  fid uuid;
  r record;
  v_reason text := p_reason;
  v_status text;
  v_related uuid;
  v_other uuid;
  v_id uuid := gen_random_uuid();
  tid uuid;
begin
  select family_id into fid from family_members where user_id = p_user_id;
  if fid is null then raise exception 'Bukan anggota keluarga'; end if;
  -- Satu per satu per keluarga: dua notifikasi bersamaan tidak saling melewati pemeriksaan dobel.
  perform pg_advisory_xact_lock(hashtextextended('notif:' || fid, 0));
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);

  select * into r from jsonb_to_record(p_row) as x(type txn_type, amount bigint, occurred_on date, description text, account_id uuid, category_id uuid);

  -- Notifikasi yang persis sama dalam 2 menit = kiriman ulang dari HP.
  if exists (select 1 from notification_inbox where user_id = p_user_id and text_hash = p_hash and created_at > now() - interval '2 minutes') then
    return 'repeat';
  end if;

  insert into notification_sources (user_id, source, account_id) values (p_user_id, p_source, r.account_id)
  on conflict (user_id, source) do nothing;

  if v_reason = 'transfer' then
    -- Bank dan e-wallet sama-sama memberi tahu satu pemindahan: cukup satu yang ditanyakan.
    select id into v_other from notification_inbox
    where family_id = fid and reason = 'transfer' and status = 'pending' and amount = r.amount and occurred_on = r.occurred_on and source <> p_source
    limit 1;
    if v_other is not null or exists (
      select 1 from transactions t where t.family_id = fid and t.status = 'confirmed' and t.type = 'transfer' and t.amount = r.amount and t.occurred_on = r.occurred_on
        and not exists (select 1 from notification_inbox i where i.transaction_id = t.id and i.user_id = p_user_id and i.source = p_source)
    ) then
      v_status := 'dismissed';
    else
      -- Sisi satunya mungkin sudah telanjur tercatat sebagai pengeluaran/pemasukan.
      select t.id into v_related from transactions t join notification_inbox i on i.transaction_id = t.id
      where t.family_id = fid and t.status = 'confirmed' and t.type <> 'transfer' and t.amount = r.amount and t.occurred_on = r.occurred_on and i.source <> p_source
      order by t.created_at desc limit 1;
    end if;
  elsif v_reason is null then
    -- Sudah dicatat lewat WhatsApp, manual, atau aplikasi lain? Notifikasi dari aplikasi yang sama
    -- adalah kejadian tersendiri (mis. dua kali parkir), jadi tidak dianggap dobel.
    select t.id into v_related from transactions t
    where t.family_id = fid and t.status = 'confirmed' and t.type = r.type and t.amount = r.amount and t.occurred_on = r.occurred_on
      and not exists (select 1 from notification_inbox i where i.transaction_id = t.id and i.user_id = p_user_id and i.source = p_source)
    order by t.created_at desc limit 1;
    if v_related is not null then
      v_reason := 'duplicate';
    else
      -- Uang keluar dari satu akun dan masuk ke akun lain dengan nominal sama: kemungkinan pindah dana.
      select t.id into v_related from transactions t join notification_inbox i on i.transaction_id = t.id
      where t.family_id = fid and t.status = 'confirmed' and t.type <> 'transfer' and t.type <> r.type
        and t.amount = r.amount and t.occurred_on = r.occurred_on and t.account_id <> r.account_id
      order by t.created_at desc limit 1;
      if v_related is not null then v_reason := 'transfer'; end if;
    end if;
  end if;

  v_status := coalesce(v_status, case when v_reason is null then 'recorded' else 'pending' end);
  if v_status = 'recorded' then
    if r.category_id is null then
      insert into categories (family_id, kind, group_name, name, sort_order) values (fid, r.type::text::category_kind, 'Lainnya', 'Belum dikategorikan', 999)
      on conflict (family_id, kind, name) do update set archived_at = null
      returning id into r.category_id;
    end if;
    insert into transactions (family_id, type, occurred_on, amount, account_id, category_id, description, paid_by, created_by, client_request_id)
    values (fid, r.type, r.occurred_on, r.amount, r.account_id, r.category_id, left(r.description, 280), p_user_id, p_user_id, v_id)
    returning id into tid;
  end if;

  insert into notification_inbox (id, family_id, user_id, text_hash, source, body, type, amount, occurred_on, description, account_id, category_id, reason, status, transaction_id, related_txn_id)
  values (v_id, fid, p_user_id, p_hash, p_source, case when v_status = 'pending' then left(p_body, 500) end, r.type, r.amount, r.occurred_on, left(r.description, 280),
          r.account_id, r.category_id, v_reason, v_status, tid, v_related);
  return v_status;
end $$;

revoke execute on function public.notif_create_key(), public.notif_revoke_key(), public.notif_set_source(text, uuid), public.notif_dismiss(uuid),
  public.notif_resolve(uuid, public.txn_type, uuid, uuid, uuid) from public, anon;
grant  execute on function public.notif_create_key(), public.notif_revoke_key(), public.notif_set_source(text, uuid), public.notif_dismiss(uuid),
  public.notif_resolve(uuid, public.txn_type, uuid, uuid, uuid) to authenticated;
revoke execute on function public.notif_save(uuid, text, text, text, jsonb, text) from public, anon, authenticated;
grant  execute on function public.notif_save(uuid, text, text, text, jsonb, text) to service_role;
