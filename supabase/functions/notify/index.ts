// Sends phone notifications for nudges, chat messages, reactions and announcements.
// Called by the database (see supabase/push.sql). Needs the secrets VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, WEBHOOK_SECRET.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
webpush.setVapidDetails('https://stavsharon50-prog.github.io/stav-eden-wedding/', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

const EMOJI: Record<string, string> = { love: '❤️', lol: '😂', cry: '🥹', dance: '💃' };
const firstName = (g: any) => String(g?.name || 'מישהו').split(' ')[0];
const byGender = (g: any, m: string, f: string) => (g?.gender === 'f' ? f : m);
async function guest(id: string) {
  const { data } = await sb.from('guests').select('name,gender').eq('id', id).maybeSingle();
  return data;
}

Deno.serve(async (req) => {
  if (req.headers.get('x-webhook-secret') !== Deno.env.get('WEBHOOK_SECRET')) return new Response('forbidden', { status: 403 });
  const { table, record } = await req.json();
  let to: string[] | 'all' = [];
  let msg: Record<string, string> | null = null;

  if (table === 'nudges') {
    const g = await guest(record.from_id);
    to = [record.to_id];
    msg = { title: firstName(g) + ' ' + byGender(g, 'נדנד', 'נדנדה') + ' לך 👉', body: 'אולי שווה להגיד שלום?', tag: 'nudge-' + record.from_id };
  } else if (table === 'messages') {
    const g = await guest(record.from_id);
    to = [record.to_id];
    msg = { title: '💬 ' + (g?.name || 'הודעה חדשה'), body: String(record.body).slice(0, 160), tag: 'chat-' + record.from_id };
  } else if (table === 'reactions') {
    const { data: post } = await sb.from('posts').select('guest_id').eq('id', record.post_id).maybeSingle();
    if (!post || post.guest_id === record.guest_id) return new Response('ok');
    const { count } = await sb.from('reactions').select('*', { count: 'exact', head: true }).eq('post_id', record.post_id).neq('guest_id', post.guest_id);
    const g = await guest(record.guest_id);
    to = [post.guest_id];
    const others = (count || 1) - 1;
    msg = {
      title: (EMOJI[record.kind] || '❤️') + ' ' + (others > 0 ? firstName(g) + ' ועוד ' + others + ' הגיבו לברכה שלך' : firstName(g) + ' ' + byGender(g, 'הגיב', 'הגיבה') + ' לברכה שלך'),
      body: 'בואו לראות מה כתבו',
      tag: 'react-' + record.post_id
    };
  } else if (table === 'announcements') {
    to = 'all';
    msg = { title: '📣 סתיו ועדן', body: String(record.body), tag: 'ann-' + record.id };
  }
  if (!msg) return new Response('ok');

  let q = sb.from('push_subs').select('endpoint,p256dh,auth');
  if (to !== 'all') q = q.in('guest_id', to);
  const { data: subs } = await q;
  await Promise.all((subs || []).map(async (s: any) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 3600, urgency: 'high' });
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await sb.from('push_subs').delete().eq('endpoint', s.endpoint);
    }
  }));
  return new Response('ok');
});
