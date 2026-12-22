-- Stav & Eden wedding app: database, access rules, file storage and live updates.
-- Run once in Supabase: SQL Editor -> New query -> paste everything -> Run.
-- Then set your private admin code in a separate query (see README), never in this file.

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists public.guests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null,
  name text not null check (char_length(name) between 1 and 60),
  gender text check (gender in ('m','f','x')),
  insta text check (char_length(insta) <= 40),
  status text not null default 'hidden' check (status in ('hidden','looking','dance','taken','complicated')),
  fact text check (char_length(fact) <= 140),
  photo_url text,
  table_no int check (table_no between 1 and 500),
  created_at timestamptz not null default now()
);

-- phone numbers live apart, readable only by their owner and the couple
create table if not exists public.guest_private (
  guest_id uuid primary key references public.guests(id) on delete cascade,
  phone text not null unique check (char_length(phone) between 9 and 15)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid not null references public.guests(id) on delete cascade,
  body text check (char_length(body) <= 1000),
  photo_path text,
  audio_path text,
  audio_secs int,
  priv boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  check (coalesce(body, '') <> '' or photo_path is not null or audio_path is not null)
);

create table if not exists public.reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  guest_id uuid not null references public.guests(id) on delete cascade,
  kind text not null check (kind in ('love','lol','cry','dance')),
  created_at timestamptz not null default now(),
  primary key (post_id, guest_id, kind)
);

create table if not exists public.nudges (
  from_id uuid not null references public.guests(id) on delete cascade,
  to_id uuid not null references public.guests(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.guests(id) on delete cascade,
  to_id uuid not null references public.guests(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.admins (user_id uuid primary key);
create table if not exists public.settings (key text primary key, value text not null);
insert into public.settings(key, value) values ('admin_code', 'CHANGE_ME') on conflict (key) do nothing;

create index if not exists posts_created on public.posts(created_at desc);
create index if not exists messages_pair on public.messages(from_id, to_id);

-- ---------- helper functions ----------
create or replace function public.my_guest_id() returns uuid
language sql stable security definer set search_path = public as
$$ select id from public.guests where user_id = auth.uid() $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

create or replace function public.register_guest(
  p_name text, p_phone text, p_gender text, p_table int
) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'no_session'; end if;
  select id into gid from guests where user_id = auth.uid();
  if gid is not null then return gid; end if;
  if exists (select 1 from guest_private where phone = p_phone) then raise exception 'phone_taken'; end if;
  insert into guests(user_id, name, gender, table_no)
    values (auth.uid(), trim(p_name), nullif(p_gender, ''), p_table)
    returning id into gid;
  insert into guest_private(guest_id, phone) values (gid, p_phone);
  return gid;
end $$;

-- sign in again on another phone with the same number
create or replace function public.claim_guest(p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'no_session'; end if;
  select guest_id into gid from guest_private where phone = p_phone;
  if gid is null then return null; end if;
  delete from guests where user_id = auth.uid() and id <> gid;
  update guests set user_id = auth.uid() where id = gid;
  return gid;
end $$;

create or replace function public.my_phone() returns text
language sql stable security definer set search_path = public as
$$ select phone from public.guest_private where guest_id = public.my_guest_id() $$;

create or replace function public.become_admin(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare real_code text;
begin
  if auth.uid() is null then return false; end if;
  select value into real_code from settings where key = 'admin_code';
  if real_code is null or real_code = 'CHANGE_ME' or length(real_code) < 6 or p_code is distinct from real_code then
    return false;
  end if;
  insert into admins(user_id) values (auth.uid()) on conflict do nothing;
  return true;
end $$;

create or replace function public.admin_guests()
returns table (id uuid, name text, phone text, table_no int, status text, insta text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, p.phone, g.table_no, g.status, g.insta, g.created_at
  from guests g left join guest_private p on p.guest_id = g.id
  where public.is_admin()
  order by g.created_at
$$;

revoke all on function public.register_guest(text, text, text, int) from public, anon;
revoke all on function public.claim_guest(text) from public, anon;
revoke all on function public.become_admin(text) from public, anon;
revoke all on function public.admin_guests() from public, anon;
revoke all on function public.my_phone() from public, anon;
grant execute on function public.register_guest(text, text, text, int) to authenticated;
grant execute on function public.claim_guest(text) to authenticated;
grant execute on function public.become_admin(text) to authenticated;
grant execute on function public.admin_guests() to authenticated;
grant execute on function public.my_phone() to authenticated;
grant execute on function public.my_guest_id() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- ---------- access rules ----------
alter table public.guests enable row level security;
alter table public.guest_private enable row level security;
alter table public.posts enable row level security;
alter table public.reactions enable row level security;
alter table public.nudges enable row level security;
alter table public.messages enable row level security;
alter table public.admins enable row level security;
alter table public.settings enable row level security;

grant usage on schema public to authenticated;
grant select, update on public.guests to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, delete on public.reactions, public.nudges to authenticated;
grant select, insert on public.messages to authenticated;
revoke all on public.guest_private, public.admins, public.settings from anon, authenticated;
revoke all on public.guests, public.posts, public.reactions, public.nudges, public.messages from anon;

-- guests: everyone signed in sees profiles; you change only your own
create policy guests_read on public.guests for select to authenticated using (true);
create policy guests_update on public.guests for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- greetings: public ones for all; "couple only" ones for the author and the couple; hidden ones for the couple
create policy posts_read on public.posts for select to authenticated using (
  public.is_admin() or (not hidden and (not priv or guest_id = public.my_guest_id()))
);
create policy posts_insert on public.posts for insert to authenticated
  with check (guest_id = public.my_guest_id() and hidden = false);
create policy posts_admin_update on public.posts for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy posts_delete on public.posts for delete to authenticated
  using (guest_id = public.my_guest_id() or public.is_admin());

create policy reactions_read on public.reactions for select to authenticated using (true);
create policy reactions_insert on public.reactions for insert to authenticated with check (guest_id = public.my_guest_id());
create policy reactions_delete on public.reactions for delete to authenticated using (guest_id = public.my_guest_id());

-- nudges: only the two people involved see them
create policy nudges_read on public.nudges for select to authenticated
  using (from_id = public.my_guest_id() or to_id = public.my_guest_id());
create policy nudges_insert on public.nudges for insert to authenticated with check (from_id = public.my_guest_id());
create policy nudges_delete on public.nudges for delete to authenticated using (from_id = public.my_guest_id());

-- chat: private to the two people; you can write once they nudged you or wrote to you
create policy messages_read on public.messages for select to authenticated
  using (from_id = public.my_guest_id() or to_id = public.my_guest_id());
create policy messages_insert on public.messages for insert to authenticated with check (
  from_id = public.my_guest_id() and (
    exists (select 1 from public.nudges n where n.from_id = messages.to_id and n.to_id = messages.from_id)
    or exists (select 1 from public.messages m where m.from_id = messages.to_id and m.to_id = messages.from_id)
  )
);

-- ---------- file storage ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', true, 26214400), ('private', 'private', false, 26214400)
on conflict (id) do nothing;

create policy "wedding upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('media', 'private') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wedding read private" on storage.objects for select to authenticated
  using (bucket_id = 'private' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "wedding delete own" on storage.objects for delete to authenticated
  using (bucket_id in ('media', 'private') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ---------- live updates ----------
alter publication supabase_realtime add table public.guests, public.posts, public.reactions, public.nudges, public.messages;
