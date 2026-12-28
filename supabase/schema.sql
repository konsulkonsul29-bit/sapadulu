-- SapaDulu schema — jalankan SEKALI di project Supabase baru (SQL Editor).
-- Aman dijalankan ulang sebagian besar (create if not exists / or replace).
create extension if not exists pgcrypto;

create table if not exists public.admins (email text primary key);
-- GANTI email di bawah dengan email admin kamu, lalu jalankan baris ini:
-- insert into public.admins(email) values ('email-admin-kamu@example.com') on conflict do nothing;

create table if not exists public.profiles (
  id uuid primary key,
  username text unique not null check (username ~ '^[a-z0-9_.-]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  birth_date date not null,
  gender text not null check (gender in ('perempuan','laki-laki')),
  city text not null default '' check (char_length(city) <= 60),
  vibe text[] not null default '{}',
  is_guest boolean not null default false,
  plus_until timestamptz,
  badge_visible boolean not null default true,
  silent_mode boolean not null default false,
  filter_gender text check (filter_gender in ('perempuan','laki-laki')),
  filter_city text,
  show_online boolean not null default true,
  notify_messages boolean not null default true,
  safety_score int not null default 100 check (safety_score between 0 and 100),
  violation_points int not null default 0,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.match_queue (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  priority int not null default 1,
  enqueued_at timestamptz not null default now()
);

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'anon' check (kind in ('anon','friend')),
  status text not null default 'active' check (status in ('active','ended')),
  match_reason text not null default '',
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check (user_a <> user_b)
);
create index if not exists chats_users_idx on public.chats(user_a, user_b, status);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  sender uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  kind text not null default 'text' check (kind in ('text','system','kudos','sticker','icebreaker')),
  created_at timestamptz not null default now()
);
create index if not exists messages_chat_idx on public.messages(chat_id, created_at);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','expired')),
  created_at timestamptz not null default now()
);

create table if not exists public.friendships (
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  chat_id uuid not null references public.chats(id) on delete cascade,
  streak_days int not null default 1,
  last_chat_date date not null default current_date,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create table if not exists public.blocks (
  blocker uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references public.profiles(id) on delete cascade,
  reported uuid not null references public.profiles(id) on delete cascade,
  chat_id uuid references public.chats(id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 500),
  status text not null default 'open' check (status in ('open','reviewed','actioned')),
  created_at timestamptz not null default now()
);

create table if not exists public.coin_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount int not null,
  reason text not null,
  ref_id text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('plus','coins')),
  package text not null,
  amount_rp int not null check (amount_rp > 0),
  coins int not null default 0,
  days int not null default 0,
  unique_code int not null check (unique_code between 1 and 999),
  transfer_amount int not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '2 hours',
  decided_by text,
  decided_at timestamptz
);

create table if not exists public.checkins (
  user_id uuid not null references public.profiles(id) on delete cascade,
  checkin_date date not null default current_date,
  day_index int not null check (day_index between 1 and 7),
  coins int not null,
  primary key (user_id, checkin_date)
);

create table if not exists public.mission_claims (
  user_id uuid not null references public.profiles(id) on delete cascade,
  mission_date date not null default current_date,
  mission text not null,
  coins int not null,
  primary key (user_id, mission_date, mission)
);

create table if not exists public.kudos (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  chat_id uuid references public.chats(id) on delete set null,
  special boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.admins where email = lower(coalesce(auth.jwt()->>'email','')));
$$;

create or replace function public.age_years(birth date) returns int
language sql stable as $$ select extract(year from age(current_date, birth))::int $$;

create or replace function public.is_plus(p uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select coalesce((select plus_until > now() from public.profiles where id=p), false);
$$;

create or replace function public.coin_balance(p uuid) returns int
language sql stable security definer set search_path=public as $$
  select coalesce(sum(amount),0)::int from public.coin_ledger where user_id=p;
$$;

-- ===== Profil =====
create or replace function public.upsert_profile(
  p_username text, p_display_name text, p_birth_date date, p_gender text,
  p_city text, p_vibe text[], p_is_guest boolean default false)
returns public.profiles language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); old public.profiles; result public.profiles;
begin
  if me is null then raise exception 'Belum masuk'; end if;
  if public.age_years(p_birth_date) < 18 then raise exception 'SapaDulu khusus 18 tahun ke atas'; end if;
  if p_gender not in ('perempuan','laki-laki') then raise exception 'Gender tidak valid'; end if;
  select * into old from public.profiles where id=me;
  if found then
    -- tanggal lahir + gender terkunci
    update public.profiles set username=lower(p_username), display_name=p_display_name,
      city=coalesce(p_city,''), vibe=coalesce(p_vibe,'{}'), last_seen_at=now()
    where id=me returning * into result;
  else
    insert into public.profiles(id,username,display_name,birth_date,gender,city,vibe,is_guest,last_seen_at)
    values(me,lower(p_username),p_display_name,p_birth_date,p_gender,coalesce(p_city,''),coalesce(p_vibe,'{}'),p_is_guest,now())
    returning * into result;
  end if;
  return result;
end $$;

create or replace function public.set_preferences(
  p_badge_visible boolean, p_silent_mode boolean, p_filter_gender text,
  p_filter_city text, p_show_online boolean, p_notify boolean)
returns void language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Belum masuk'; end if;
  if (p_silent_mode or p_filter_gender is not null or nullif(trim(coalesce(p_filter_city,'')),'') is not null)
     and not public.is_plus(me) then
    raise exception 'Fitur ini khusus SapaPlus';
  end if;
  update public.profiles set badge_visible=p_badge_visible, silent_mode=p_silent_mode,
    filter_gender=p_filter_gender, filter_city=nullif(trim(coalesce(p_filter_city,'')),''),
    show_online=p_show_online, notify_messages=p_notify where id=me;
end $$;

create or replace function public.touch_presence() returns void
language sql security definer set search_path=public as $$
  update public.profiles set last_seen_at=now() where id=auth.uid();
$$;

-- ===== Matching =====
create or replace function public.enqueue_match()
returns uuid language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); my public.profiles; cand public.profiles; new_chat uuid; reason text; shared text[];
begin
  if me is null then raise exception 'Belum masuk'; end if;
  select * into my from public.profiles where id=me;
  if not found then raise exception 'Lengkapi profil dulu'; end if;
  -- sudah punya chat anonim aktif? kembalikan itu
  select id into new_chat from public.chats
   where kind='anon' and status='active' and (user_a=me or user_b=me) limit 1;
  if new_chat is not null then return new_chat; end if;

  select p.* into cand
  from public.match_queue q join public.profiles p on p.id=q.user_id
  where q.user_id <> me
    and not exists(select 1 from public.blocks b where (b.blocker=me and b.blocked=p.id) or (b.blocker=p.id and b.blocked=me))
    -- filter saya (hanya berlaku kalau saya SapaPlus)
    and (not public.is_plus(me) or my.filter_gender is null or p.gender = my.filter_gender)
    and (not public.is_plus(me) or my.filter_city is null or lower(p.city) = lower(my.filter_city))
    -- filter lawan (hanya berlaku kalau lawan SapaPlus)
    and (not public.is_plus(p.id) or p.filter_gender is null or my.gender = p.filter_gender)
    and (not public.is_plus(p.id) or p.filter_city is null or lower(my.city) = lower(p.filter_city))
  order by q.priority desc, q.enqueued_at asc
  limit 1
  for update of q skip locked;

  if cand.id is null then
    insert into public.match_queue(user_id, priority)
    values(me, case when public.is_plus(me) then 2 else 1 end)
    on conflict(user_id) do update set priority=excluded.priority;
    return null;
  end if;

  delete from public.match_queue where user_id in (me, cand.id);
  select array_agg(v) into shared from unnest(my.vibe) v where v = any(cand.vibe);
  reason := case
    when shared is not null and array_length(shared,1) > 0 then 'Vibe nyambung: ' || array_to_string(shared, ', ')
    when my.city <> '' and lower(my.city)=lower(cand.city) then 'Kota yang sama: ' || my.city
    else 'Sama-sama lagi pengen ngobrol' end;
  insert into public.chats(user_a,user_b,kind,status,match_reason)
  values(me,cand.id,'anon','active',reason) returning id into new_chat;
  return new_chat;
end $$;

create or replace function public.cancel_queue() returns void
language sql security definer set search_path=public as $$
  delete from public.match_queue where user_id=auth.uid();
$$;

create or replace function public.end_chat(p_chat uuid) returns void
language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid();
begin
  update public.chats set status='ended', ended_at=now()
   where id=p_chat and kind='anon' and (user_a=me or user_b=me);
  update public.friend_requests set status='expired'
   where chat_id=p_chat and status='pending';
end $$;

-- Info lawan sesuai konteks: anonim = gender+umur saja (Mode Senyap menyembunyikan),
-- teman = nama, username, umur persis, online.
create or replace function public.chat_partner(p_chat uuid)
returns table(chat_id uuid, kind text, status text, match_reason text,
  partner_id uuid, label text, username text, age int, gender text, city text,
  vibe text[], is_plus boolean, online boolean, streak_days int)
language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); c public.chats; p public.profiles; silent boolean; fr public.friendships;
begin
  select * into c from public.chats where id=p_chat and (user_a=me or user_b=me);
  if not found then raise exception 'Chat tidak ditemukan'; end if;
  select * into p from public.profiles where id = case when c.user_a=me then c.user_b else c.user_a end;
  silent := public.is_plus(p.id) and p.silent_mode and c.kind='anon';
  select * into fr from public.friendships
   where least(me,p.id)=user_a and greatest(me,p.id)=user_b;
  return query select c.id, c.kind, c.status, c.match_reason, p.id,
    case when c.kind='friend' then p.display_name
         when silent then 'Anonim (Mode Senyap)'
         else (case p.gender when 'perempuan' then 'Perempuan' else 'Laki-laki' end) || ', ' || public.age_years(p.birth_date) end,
    case when c.kind='friend' then p.username else null end,
    case when silent then null else public.age_years(p.birth_date) end,
    case when silent then null else p.gender end,
    case when c.kind='friend' then p.city else null end,
    p.vibe,
    (public.is_plus(p.id) and p.badge_visible),
    (p.show_online and p.last_seen_at > now() - interval '2 minutes'),
    coalesce(fr.streak_days, 0);
end $$;

create or replace function public.my_chats()
returns table(chat_id uuid, kind text, status text, partner_label text, username text,
  age int, online boolean, streak_days int, last_body text, last_at timestamptz, unread_hint int)
language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid();
begin
  return query
  select c.id, c.kind, c.status,
    case when c.kind='friend' then p.display_name
         when public.is_plus(p.id) and p.silent_mode then 'Anonim (Mode Senyap)'
         else (case p.gender when 'perempuan' then 'Perempuan' else 'Laki-laki' end) || ', ' || public.age_years(p.birth_date) end,
    case when c.kind='friend' then p.username else null end,
    case when c.kind='anon' and public.is_plus(p.id) and p.silent_mode then null else public.age_years(p.birth_date) end,
    (p.show_online and p.last_seen_at > now() - interval '2 minutes'),
    coalesce(fr.streak_days,0),
    (select m.body from public.messages m where m.chat_id=c.id order by m.created_at desc limit 1),
    (select m.created_at from public.messages m where m.chat_id=c.id order by m.created_at desc limit 1),
    0
  from public.chats c
  join public.profiles p on p.id = case when c.user_a=me then c.user_b else c.user_a end
  left join public.friendships fr on fr.user_a=least(me,p.id) and fr.user_b=greatest(me,p.id)
  where (c.user_a=me or c.user_b=me) and (c.kind='friend' or c.status='active')
  order by coalesce((select max(m.created_at) from public.messages m where m.chat_id=c.id), c.created_at) desc;
end $$;

-- ===== Pesan =====
create or replace function public.send_message(p_chat uuid, p_body text, p_kind text default 'text')
returns public.messages language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); c public.chats; msg public.messages; bad boolean;
begin
  select * into c from public.chats where id=p_chat and (user_a=me or user_b=me);
  if not found then raise exception 'Chat tidak ditemukan'; end if;
  if c.status <> 'active' and c.kind='anon' then raise exception 'Chat sudah berakhir'; end if;
  if exists(select 1 from public.blocks b where (b.blocker=c.user_a and b.blocked=c.user_b) or (b.blocker=c.user_b and b.blocked=c.user_a)) then
    raise exception 'Chat diblokir';
  end if;
  bad := p_body ~* '(https?://|www\.|[a-z0-9-]+\.(com|id|net|org|io|xyz|chat|app|co)\b|wa\.me|t\.me/)'
      or p_body ~* '\m(anjing|bangsat|kontol|memek|ngentot|bajingan|tolol|goblok)\M';
  if bad and p_kind='text' then
    update public.profiles set violation_points=violation_points+1,
      safety_score=greatest(0,safety_score-5) where id=me;
    raise exception 'Pesan ditolak: link dan kata kasar tidak boleh di SapaDulu. +1 poin pelanggaran.';
  end if;
  if p_kind='sticker' then
    if public.coin_balance(me) < 5 then raise exception 'Koin Sapa kurang, stiker spesial butuh 5 Koin'; end if;
    insert into public.coin_ledger(user_id,amount,reason,ref_id)
    values(me,-5,'Stiker spesial','sticker-'||gen_random_uuid());
  end if;
  insert into public.messages(chat_id,sender,body,kind) values(p_chat,me,left(p_body,1000),p_kind)
  returning * into msg;
  -- streak Lingkar
  if c.kind='friend' then
    update public.friendships set
      streak_days = case when last_chat_date = current_date then streak_days
                         when last_chat_date = current_date - 1 then streak_days + 1
                         else 1 end,
      last_chat_date = current_date
    where chat_id=p_chat;
  end if;
  update public.profiles set last_seen_at=now() where id=me;
  return msg;
end $$;

-- ===== Lingkar (teman) =====
create or replace function public.request_friend(p_chat uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); c public.chats; rid uuid;
begin
  select * into c from public.chats where id=p_chat and kind='anon' and status='active' and (user_a=me or user_b=me);
  if not found then raise exception 'Chat anonim aktif tidak ditemukan'; end if;
  if (select is_guest from public.profiles where id=me) then
    raise exception 'Tamu belum bisa Simpan ke Lingkar, daftar akun dulu ya';
  end if;
  if exists(select 1 from public.friend_requests where chat_id=p_chat and status='pending') then
    raise exception 'Permintaan sudah terkirim, menunggu jawaban';
  end if;
  insert into public.friend_requests(chat_id,from_user,to_user)
  values(p_chat, me, case when c.user_a=me then c.user_b else c.user_a end)
  returning id into rid;
  return rid;
end $$;

create or replace function public.respond_friend(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); r public.friend_requests; c public.chats;
begin
  select * into r from public.friend_requests where id=p_request and to_user=me and status='pending';
  if not found then raise exception 'Permintaan tidak ditemukan atau sudah batal'; end if;
  select * into c from public.chats where id=r.chat_id;
  if c.status <> 'active' then
    update public.friend_requests set status='expired' where id=p_request;
    raise exception 'Chat sudah berakhir, permintaan batal otomatis';
  end if;
  if p_accept then
    update public.friend_requests set status='accepted' where id=p_request;
    update public.chats set kind='friend', status='active' where id=r.chat_id;
    insert into public.friendships(user_a,user_b,chat_id)
    values(least(r.from_user,r.to_user), greatest(r.from_user,r.to_user), r.chat_id)
    on conflict do nothing;
  else
    update public.friend_requests set status='declined' where id=p_request;
  end if;
end $$;

create or replace function public.report_user(p_chat uuid, p_reason text) returns void
language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); c public.chats; other uuid;
begin
  select * into c from public.chats where id=p_chat and (user_a=me or user_b=me);
  if not found then raise exception 'Chat tidak ditemukan'; end if;
  other := case when c.user_a=me then c.user_b else c.user_a end;
  insert into public.reports(reporter,reported,chat_id,reason) values(me,other,p_chat,left(p_reason,500));
  update public.profiles set safety_score=greatest(0,safety_score-2) where id=other;
end $$;

create or replace function public.block_user(p_chat uuid) returns void
language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); c public.chats; other uuid;
begin
  select * into c from public.chats where id=p_chat and (user_a=me or user_b=me);
  if not found then raise exception 'Chat tidak ditemukan'; end if;
  other := case when c.user_a=me then c.user_b else c.user_a end;
  insert into public.blocks(blocker,blocked) values(me,other) on conflict do nothing;
  if c.kind='anon' then perform public.end_chat(p_chat); end if;
end $$;

create or replace function public.give_kudos(p_chat uuid, p_special boolean default false) returns void
language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); c public.chats; other uuid;
begin
  select * into c from public.chats where id=p_chat and (user_a=me or user_b=me);
  if not found then raise exception 'Chat tidak ditemukan'; end if;
  other := case when c.user_a=me then c.user_b else c.user_a end;
  if p_special then
    if public.coin_balance(me) < 5 then raise exception 'Koin Sapa kurang, kudos spesial butuh 5 Koin'; end if;
    insert into public.coin_ledger(user_id,amount,reason,ref_id)
    values(me,-5,'Kudos spesial','kudos-'||gen_random_uuid());
  end if;
  insert into public.kudos(from_user,to_user,chat_id,special) values(me,other,p_chat,p_special);
  update public.profiles set safety_score=least(100,safety_score+1) where id=other;
end $$;

-- ===== Koin, pembelian manual, Sapa Harian =====
create or replace function public.my_wallet()
returns table(balance int, plus_until timestamptz, ledger jsonb, purchases jsonb)
language sql security definer set search_path=public as $$
  select public.coin_balance(auth.uid()),
    (select plus_until from public.profiles where id=auth.uid()),
    coalesce((select jsonb_agg(x order by x.created_at desc) from
      (select amount,reason,created_at from public.coin_ledger where user_id=auth.uid() order by created_at desc limit 50) x),'[]'),
    coalesce((select jsonb_agg(y order by y.created_at desc) from
      (select id,kind,package,amount_rp,coins,days,transfer_amount,status,expires_at,created_at
       from public.purchases where user_id=auth.uid() order by created_at desc limit 20) y),'[]');
$$;

-- Harga ditentukan SERVER, bukan dari browser.
create or replace function public.create_purchase(p_kind text, p_package text)
returns public.purchases language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); price int; coins int := 0; days int := 0; code int; pur public.purchases;
begin
  if me is null then raise exception 'Belum masuk'; end if;
  if (select is_guest from public.profiles where id=me) then
    raise exception 'Tamu belum bisa membeli, daftar akun dulu ya';
  end if;
  if p_kind='plus' then
    days := case p_package when 'plus7' then 7 when 'plus30' then 30 when 'plus90' then 90 when 'plus365' then 365 else 0 end;
    price := case p_package when 'plus7' then 10000 when 'plus30' then 25000 when 'plus90' then 65000 when 'plus365' then 175000 else 0 end;
  elsif p_kind='coins' then
    coins := case p_package when 'coins100' then 100 when 'coins275' then 275 when 'coins575' then 575 when 'coins1200' then 1200 else 0 end;
    price := case p_package when 'coins100' then 10000 when 'coins275' then 25000 when 'coins575' then 50000 when 'coins1200' then 100000 else 0 end;
  end if;
  if price = 0 then raise exception 'Paket tidak dikenal'; end if;
  code := 1 + floor(random()*999)::int;
  insert into public.purchases(user_id,kind,package,amount_rp,coins,days,unique_code,transfer_amount)
  values(me,p_kind,p_package,price,coins,days,code,price+code) returning * into pur;
  return pur;
end $$;

create or replace function public.redeem_plus_day() returns timestamptz
language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); until timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('coins:'||me));
  if public.coin_balance(me) < 40 then raise exception 'Koin Sapa kurang, butuh 40 Koin'; end if;
  insert into public.coin_ledger(user_id,amount,reason,ref_id)
  values(me,-40,'Tukar SapaPlus 1 hari','redeem-'||gen_random_uuid());
  update public.profiles
     set plus_until = greatest(coalesce(plus_until,now()),now()) + interval '1 day'
   where id=me returning plus_until into until;
  return until;
end $$;

create or replace function public.claim_checkin()
returns table(day_index int, coins int, balance int)
language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); yesterday public.checkins; idx int; reward int;
  rewards int[] := array[1,1,2,2,3,3,10];
begin
  if exists(select 1 from public.checkins where user_id=me and checkin_date=current_date) then
    raise exception 'Sapa Harian hari ini sudah diklaim';
  end if;
  select * into yesterday from public.checkins where user_id=me and checkin_date=current_date-1;
  idx := case when found then (yesterday.day_index % 7) + 1 else 1 end;
  reward := rewards[idx];
  insert into public.checkins(user_id,day_index,coins) values(me,idx,reward);
  insert into public.coin_ledger(user_id,amount,reason,ref_id)
  values(me,reward,'Sapa Harian hari ke-'||idx,'checkin-'||me||'-'||current_date);
  return query select idx, reward, public.coin_balance(me);
end $$;

create or replace function public.claim_mission(p_mission text)
returns int language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); done boolean := false; reward int := 2;
begin
  if p_mission='sapa_baru' then
    done := exists(select 1 from public.chats where kind='anon' and (user_a=me or user_b=me)
                   and created_at::date=current_date);
  elsif p_mission='kasih_kudos' then
    done := exists(select 1 from public.kudos where from_user=me and created_at::date=current_date);
  elsif p_mission='chat_lingkar' then
    done := exists(select 1 from public.messages m join public.chats c on c.id=m.chat_id
                   where m.sender=me and c.kind='friend' and m.created_at::date=current_date);
  else raise exception 'Misi tidak dikenal'; end if;
  if not done then raise exception 'Misi belum selesai'; end if;
  insert into public.mission_claims(user_id,mission,coins) values(me,p_mission,reward);
  insert into public.coin_ledger(user_id,amount,reason,ref_id)
  values(me,reward,'Misi harian: '||p_mission,'mission-'||me||'-'||current_date||'-'||p_mission);
  return public.coin_balance(me);
exception when unique_violation then raise exception 'Misi ini sudah diklaim hari ini';
end $$;

-- ===== Admin pembelian manual =====
create or replace function public.admin_list_purchases()
returns table(id uuid, username text, email text, kind text, package text, amount_rp int,
  coins int, days int, transfer_amount int, status text, expires_at timestamptz, created_at timestamptz)
language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Bukan admin'; end if;
  return query select p.id, pr.username, u.email, p.kind, p.package, p.amount_rp, p.coins, p.days,
    p.transfer_amount, p.status, p.expires_at, p.created_at
  from public.purchases p join public.profiles pr on pr.id=p.user_id
  left join auth.users u on u.id=p.user_id
  order by p.created_at desc limit 100;
end $$;

create or replace function public.admin_decide_purchase(p_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path=public as $$
declare pur public.purchases; first_buy boolean;
begin
  if not public.is_admin() then raise exception 'Bukan admin'; end if;
  select * into pur from public.purchases where id=p_id and status='pending' for update;
  if not found then raise exception 'Pembelian tidak ditemukan / sudah diputuskan'; end if;
  if not p_approve then
    update public.purchases set status='rejected', decided_by=auth.jwt()->>'email', decided_at=now() where id=p_id;
    return;
  end if;
  update public.purchases set status='approved', decided_by=auth.jwt()->>'email', decided_at=now() where id=p_id;
  if pur.kind='plus' then
    update public.profiles set plus_until=greatest(coalesce(plus_until,now()),now()) + (pur.days||' days')::interval
     where id=pur.user_id;
  else
    insert into public.coin_ledger(user_id,amount,reason,ref_id)
    values(pur.user_id,pur.coins,'Top-up Koin Sapa','purchase-'||pur.id) on conflict do nothing;
    first_buy := not exists(select 1 from public.purchases
      where user_id=pur.user_id and kind='coins' and status='approved' and id<>pur.id);
    if first_buy then
      insert into public.coin_ledger(user_id,amount,reason,ref_id)
      values(pur.user_id,100,'Bonus pembelian pertama','bonus-first-'||pur.user_id) on conflict do nothing;
    end if;
  end if;
end $$;

create or replace function public.admin_list_reports()
returns table(id uuid, reporter text, reported text, reason text, status text, created_at timestamptz)
language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Bukan admin'; end if;
  return query select r.id, a.username, b.username, r.reason, r.status, r.created_at
  from public.reports r join public.profiles a on a.id=r.reporter
  join public.profiles b on b.id=r.reported order by r.created_at desc limit 100;
end $$;

create or replace function public.delete_my_data() returns void
language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Belum masuk'; end if;
  delete from public.profiles where id=me; -- cascade ke chat/pesan/koin/dll
end $$;

-- ===== RLS: ketat, tulis hanya lewat RPC =====
alter table public.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.match_queue enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.coin_ledger enable row level security;
alter table public.purchases enable row level security;
alter table public.checkins enable row level security;
alter table public.mission_claims enable row level security;
alter table public.kudos enable row level security;

drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles for select to authenticated using (id=auth.uid() or public.is_admin());
drop policy if exists chats_participant on public.chats;
create policy chats_participant on public.chats for select to authenticated using (user_a=auth.uid() or user_b=auth.uid() or public.is_admin());
drop policy if exists messages_participant on public.messages;
create policy messages_participant on public.messages for select to authenticated using (
  exists(select 1 from public.chats c where c.id=messages.chat_id and (c.user_a=auth.uid() or c.user_b=auth.uid()))
  or public.is_admin());
drop policy if exists friend_requests_party on public.friend_requests;
create policy friend_requests_party on public.friend_requests for select to authenticated
  using (from_user=auth.uid() or to_user=auth.uid());
drop policy if exists friendships_party on public.friendships;
create policy friendships_party on public.friendships for select to authenticated
  using (user_a=auth.uid() or user_b=auth.uid());
drop policy if exists purchases_own on public.purchases;
create policy purchases_own on public.purchases for select to authenticated using (user_id=auth.uid() or public.is_admin());
drop policy if exists checkins_own on public.checkins;
create policy checkins_own on public.checkins for select to authenticated using (user_id=auth.uid());
drop policy if exists missions_own on public.mission_claims;
create policy missions_own on public.mission_claims for select to authenticated using (user_id=auth.uid());
-- admins, match_queue, blocks, reports, coin_ledger, kudos: tanpa policy = tidak bisa diakses langsung.

revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.chats, public.messages, public.friend_requests,
  public.friendships, public.purchases, public.checkins, public.mission_claims to authenticated;

-- RPC hanya untuk pengguna masuk (termasuk tamu anonim Supabase)
do $$ declare f text;
begin
  foreach f in array array[
    'is_admin()','age_years(date)','is_plus(uuid)','coin_balance(uuid)',
    'upsert_profile(text,text,date,text,text,text[],boolean)',
    'set_preferences(boolean,boolean,text,text,boolean,boolean)','touch_presence()',
    'enqueue_match()','cancel_queue()','end_chat(uuid)','chat_partner(uuid)','my_chats()',
    'send_message(uuid,text,text)','request_friend(uuid)','respond_friend(uuid,boolean)',
    'report_user(uuid,text)','block_user(uuid)','give_kudos(uuid,boolean)',
    'my_wallet()','create_purchase(text,text)','redeem_plus_day()','claim_checkin()',
    'claim_mission(text)','admin_list_purchases()','admin_decide_purchase(uuid,boolean)',
    'admin_list_reports()','delete_my_data()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Realtime
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.chats;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.friend_requests;
exception when duplicate_object then null; end $$;
