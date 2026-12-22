-- Notifications, announcements from the couple, and the wedding-day schedule.
-- Run once in Supabase: SQL Editor -> New query -> paste everything -> Run (after schema.sql).
-- Then set the webhook secret in a separate query (see README), never in this file.

create extension if not exists pg_net with schema extensions;

-- phones that turned on notifications
create table if not exists public.push_subs (
  endpoint text primary key,
  guest_id uuid not null references public.guests(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon, authenticated;

create or replace function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_guest_id() is null then raise exception 'not_registered'; end if;
  insert into push_subs(endpoint, guest_id, p256dh, auth) values (p_endpoint, public.my_guest_id(), p_p256dh, p_auth)
  on conflict (endpoint) do update set guest_id = excluded.guest_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
revoke all on function public.save_push(text, text, text) from public, anon;
grant execute on function public.save_push(text, text, text) to authenticated;

-- messages from the couple to everyone
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
grant select, insert, delete on public.announcements to authenticated;
create policy ann_read on public.announcements for select to authenticated using (true);
create policy ann_insert on public.announcements for insert to authenticated with check (public.is_admin());
create policy ann_delete on public.announcements for delete to authenticated using (public.is_admin());

-- the schedule of the day (times are Israel time on 28.05.27)
create table if not exists public.schedule (
  id uuid primary key default gen_random_uuid(),
  at text not null check (at ~ '^[0-2][0-9]:[0-5][0-9]$'),
  title text not null check (char_length(title) between 1 and 40),
  sub text check (char_length(sub) <= 80)
);
alter table public.schedule enable row level security;
grant select, insert, update, delete on public.schedule to authenticated;
create policy sched_read on public.schedule for select to authenticated using (true);
create policy sched_write on public.schedule for all to authenticated using (public.is_admin()) with check (public.is_admin());
insert into public.schedule(at, title, sub)
select * from (values
  ('12:00', 'קבלת פנים', 'אוכל קטן, חיבוקים גדולים'),
  ('13:00', 'חופה', 'תפסו מקום, ותכינו טישו'),
  ('13:45', 'אוכל', 'מה שבצלחת נשאר בצלחת'),
  ('15:00', 'רחבה', 'הדיג׳יי כבר מחכה לכם'),
  ('18:00', 'הסעות חזרה', 'תל אביב · חיפה')
) v where not exists (select 1 from public.schedule);

alter publication supabase_realtime add table public.announcements, public.schedule;

-- send a notification whenever something happens
insert into public.settings(key, value) values ('webhook_secret', 'CHANGE_ME') on conflict (key) do nothing;

create or replace function public.push_hook() returns trigger
language plpgsql security definer set search_path = public as $$
declare secret text;
begin
  select value into secret from settings where key = 'webhook_secret';
  if secret is null or secret = 'CHANGE_ME' then return new; end if;
  perform net.http_post(
    url := 'https://fluvxzlqireprehcwolu.supabase.co/functions/v1/notify',
    body := jsonb_build_object('table', TG_TABLE_NAME, 'record', to_jsonb(new)),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', secret)
  );
  return new;
end $$;

drop trigger if exists push_nudges on public.nudges;
drop trigger if exists push_messages on public.messages;
drop trigger if exists push_reactions on public.reactions;
drop trigger if exists push_announcements on public.announcements;
create trigger push_nudges after insert on public.nudges for each row execute function public.push_hook();
create trigger push_messages after insert on public.messages for each row execute function public.push_hook();
create trigger push_reactions after insert on public.reactions for each row execute function public.push_hook();
create trigger push_announcements after insert on public.announcements for each row execute function public.push_hook();
