-- RSVP: the invitee list, personal answer links, and the link to the wedding-day app.
-- Run once in Supabase: SQL Editor -> New query -> paste everything -> Run (after schema.sql).

create table if not exists public.invitees (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
  name text not null check (char_length(name) between 1 and 80),
  phone text check (phone is null or char_length(phone) between 9 and 15),
  side text check (side in ('bride', 'groom', 'both')),
  grp text check (char_length(grp) <= 40),
  invited int not null default 1 check (invited between 1 and 20),
  no_whatsapp boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'yes', 'no', 'maybe')),
  count int check (count between 0 and 20),
  bus text check (bus in ('tlv', 'hfa')),
  note text check (char_length(note) <= 300),
  manual boolean not null default false,
  sent_at timestamptz,
  reminded_at timestamptz,
  answered_at timestamptz,
  guest_id uuid references public.guests(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists invitees_phone on public.invitees(phone);

alter table public.invitees enable row level security;
revoke all on public.invitees from anon;
grant select, insert, update, delete on public.invitees to authenticated;
create policy invitees_admin on public.invitees for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- what a guest sees on their personal link (nothing else about the list)
create or replace function public.rsvp_get(p_code text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('name', name, 'invited', invited, 'status', status, 'count', count, 'bus', bus, 'note', note)
  from invitees where code = p_code
$$;

-- the general link: find your invitation by phone
create or replace function public.rsvp_find(p_phone text) returns text
language sql stable security definer set search_path = public as $$
  select code from invitees where phone = p_phone order by created_at limit 1
$$;

create or replace function public.rsvp_answer(p_code text, p_status text, p_count int, p_bus text, p_note text) returns boolean
language plpgsql security definer set search_path = public as $$
declare inv int;
begin
  if p_status not in ('yes', 'no', 'maybe') then raise exception 'bad_status'; end if;
  select invited into inv from invitees where code = p_code;
  if inv is null then return false; end if;
  update invitees set
    status = p_status,
    count = case when p_status = 'no' then 0 else greatest(1, least(coalesce(p_count, 1), 20)) end,
    bus = case when p_status = 'no' then null else nullif(p_bus, '') end,
    note = nullif(left(coalesce(p_note, ''), 300), ''),
    manual = false,
    answered_at = now()
  where code = p_code;
  return true;
end $$;

revoke all on function public.rsvp_get(text) from public;
revoke all on function public.rsvp_find(text) from public;
revoke all on function public.rsvp_answer(text, text, int, text, text) from public;
grant execute on function public.rsvp_get(text) to anon, authenticated;
grant execute on function public.rsvp_find(text) to anon, authenticated;
grant execute on function public.rsvp_answer(text, text, int, text, text) to anon, authenticated;

-- when an invitee signs up in the wedding-day app, connect the two by phone
create or replace function public.link_invitee() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update invitees set guest_id = new.guest_id where phone = new.phone and guest_id is null;
  return new;
end $$;
drop trigger if exists link_invitee on public.guest_private;
create trigger link_invitee after insert on public.guest_private for each row execute function public.link_invitee();
