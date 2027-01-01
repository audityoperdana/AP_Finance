-- =====================================================================
-- Pencatatan otomatis: pilihan "Tanya dulu sebelum mencatat", per anggota.
-- Jalankan setelah 20261231120000_notifikasi.sql. Aman dijalankan ulang.
-- Tidak mengubah transaksi yang sudah ada. Bawaannya mati: semua tetap seperti sebelumnya.
-- =====================================================================

alter table public.notification_keys add column if not exists confirm_first boolean not null default false;
grant select (confirm_first) on public.notification_keys to authenticated;

alter table public.notification_inbox drop constraint if exists notification_inbox_reason_check;
alter table public.notification_inbox add constraint notification_inbox_reason_check check (reason in ('account', 'transfer', 'amount', 'duplicate', 'confirm'));

create or replace function public.notif_set_confirm(p_on boolean)
returns void language sql security definer set search_path = public as $$
  update notification_keys set confirm_first = coalesce(p_on, false) where user_id = auth.uid();
$$;
revoke execute on function public.notif_set_confirm(boolean) from public, anon;
grant  execute on function public.notif_set_confirm(boolean) to authenticated;

-- Sama seperti sebelumnya, ditambah menutup sisi lain pindah dana yang masih menunggu.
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
    -- Sisi lain dari pindah dana yang sama sudah terjawab, jadi tidak perlu ditanyakan lagi.
    if p_type = 'transfer' then
      update notification_inbox set status = 'dismissed', body = null where id = (
        select i.id from notification_inbox i
        where i.family_id = n.family_id and i.reason = 'transfer' and i.status = 'pending' and i.id <> n.id
          and i.amount = n.amount and i.occurred_on = n.occurred_on and i.source <> n.source
        order by i.created_at desc limit 1);
    end if;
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

-- Sama seperti sebelumnya, ditambah alasan 'confirm'. Hak aksesnya tidak berubah (hanya service_role).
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
  v_confirm boolean;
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
      -- Atau masih menunggu konfirmasi biasa: tanyakan keduanya sebagai pindah dana.
      if v_related is null then
        update notification_inbox set reason = 'transfer' where id = (
          select i.id from notification_inbox i
          where i.family_id = fid and i.reason = 'confirm' and i.status = 'pending'
            and i.amount = r.amount and i.occurred_on = r.occurred_on and i.source <> p_source
          order by i.created_at desc limit 1);
      end if;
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

    -- Anggota ini minta ditanya dulu: yang jelas pun menunggu satu ketukan.
    select confirm_first into v_confirm from notification_keys where user_id = p_user_id;
    if v_reason is null and v_confirm then
      v_reason := 'confirm';
    end if;
    -- Bandingkan juga dengan yang masih menunggu konfirmasi, karena belum ada di transactions.
    if v_reason is null or v_reason = 'confirm' then
      -- Keduanya tetap ditanyakan, supaya dua kejadian berbeda yang kebetulan sama nominalnya tidak hilang.
      select id into v_other from notification_inbox i
      where i.family_id = fid and i.status = 'pending' and (i.reason = 'transfer' or (i.reason = 'confirm' and i.type <> r.type))
        and i.amount = r.amount and i.occurred_on = r.occurred_on and i.source <> p_source and i.account_id is distinct from r.account_id
      order by i.created_at desc limit 1;
      if v_other is not null then
        update notification_inbox set reason = 'transfer' where id = v_other;
        v_reason := 'transfer';
      elsif exists (
        select 1 from notification_inbox i
        where i.family_id = fid and i.reason = 'confirm' and i.status = 'pending' and i.amount = r.amount and i.occurred_on = r.occurred_on
          and not (i.user_id = p_user_id and i.source = p_source) and i.type = r.type
      ) then
        v_reason := 'duplicate';
      end if;
    end if;
  end if;

  v_status := coalesce(v_status, case when v_reason is null then 'recorded' else 'pending' end);
  if v_status = 'recorded' or v_reason = 'confirm' then
    if r.category_id is null then
      insert into categories (family_id, kind, group_name, name, sort_order) values (fid, r.type::text::category_kind, 'Lainnya', 'Belum dikategorikan', 999)
      on conflict (family_id, kind, name) do update set archived_at = null
      returning id into r.category_id;
    end if;
  end if;
  if v_status = 'recorded' then
    insert into transactions (family_id, type, occurred_on, amount, account_id, category_id, description, paid_by, created_by, client_request_id)
    values (fid, r.type, r.occurred_on, r.amount, r.account_id, r.category_id, left(r.description, 280), p_user_id, p_user_id, v_id)
    returning id into tid;
  end if;

  insert into notification_inbox (id, family_id, user_id, text_hash, source, body, type, amount, occurred_on, description, account_id, category_id, reason, status, transaction_id, related_txn_id)
  values (v_id, fid, p_user_id, p_hash, p_source, case when v_status = 'pending' then left(p_body, 500) end, r.type, r.amount, r.occurred_on, left(r.description, 280),
          r.account_id, r.category_id, v_reason, v_status, tid, v_related);
  return v_status;
end $$;
