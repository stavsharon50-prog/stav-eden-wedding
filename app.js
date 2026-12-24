/* Stav & Eden wedding app: the wedding-day version.
   Guests scan the QR on their table, make a quick profile, leave greetings (text, photo, voice),
   and meet each other. Data is shared live through Supabase; without a config it runs as a local demo. */
(function () {
'use strict';

const CFG = window.WEDDING_CONFIG || {};
const CONFIGURED = !!(CFG.supabaseUrl && CFG.supabaseKey);
const REMOTE = CONFIGURED && !!window.supabase;
const sb = REMOTE ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'se-wedding-auth' } }) : null;
const PHOTO = 'assets/couple.jpg';
const LOGO = 'assets/logo.png';
const TABLE = (() => { const n = parseInt(new URLSearchParams(location.search).get('t') || '', 10); return n > 0 && n < 500 ? n : null; })();
const ERR = 'משהו השתבש בדרך. נסו שוב עוד רגע.';

const store = {
  get(k, d) { try { const v = localStorage.getItem('se_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('se_' + k, JSON.stringify(v)); } catch (e) {} }
};

/* ---------- state ---------- */
const S = {
  screen: REMOTE ? 'splash' : 'welcome', editing: false,
  name: '', phone: '', gender: '', insta: '', status: 'hidden', fact: '',
  tab: 'wall', whoQ: '', whoFilter: 'all', spot: 0, guest: null, matchWith: null, chatWith: null, chatDraft: '',
  composer: false, draft: '', draftPhoto: null, draftAudio: null, draftPriv: false, recording: false,
  sending: false, busy: false, joined: false, loginPhone: '', loginErr: '', regErr: '',
  offsets: {}, toast: '', lightbox: null, playing: null, selfieBusy: false, selfieRef: null, selfieUrl: null, a2hs: false, panel: null, pushAsk: false, pushOn: false
};
const D = { uid: null, meId: null, guests: [], posts: [], reactions: [], nudges: [], messages: [], announcements: [], schedule: [], admin: false };

/* ---------- content ---------- */
const STATUS = { hidden: 'סודי ביותר', looking: 'רווק/ה ופתוח/ה להצעות', dance: 'רווק/ה, באתי לרקוד', taken: 'תפוס/ה', complicated: 'זה מסובך' };
const REACTS = [{ k: 'love', e: '❤️', aria: 'אהבתי' }, { k: 'lol', e: '😂', aria: 'מצחיק' }, { k: 'cry', e: '🥹', aria: 'מרגש' }, { k: 'dance', e: '💃', aria: 'לרקוד' }];
const STARTERS = [
  { label: 'ברכה מרגשת', text: 'סתיו ועדן, שתמיד תסתכלו אחד על השנייה כמו שאתם מסתכלים עכשיו ' },
  { label: 'ברכה מצחיקה', text: 'מאחל/ת לכם הרבה אהבה, ושמי שמוריד את הזבל לא יתווכח ' },
  { label: 'הקלטה קולית', text: '', rec: true }
];
const ORBIT = [
  { e: '💍', r: 152, a: -125, s: 42, d: 0 }, { e: '🥂', r: 152, a: -50, s: 40, d: .6 }, { e: '💐', r: 190, a: -150, s: 44, d: 1.2 },
  { e: '💃', r: 190, a: -25, s: 40, d: .3 }, { e: '🎉', r: 152, a: 150, s: 40, d: .9 }, { e: '🍾', r: 152, a: 30, s: 38, d: 1.5 }
];
const SPARKS = [{ r: 190, a: 12, s: 30 }, { r: 188, a: 172, s: 22 }, { r: 176, a: -88, s: 26 }, { r: 206, a: -60, s: 16 }, { r: 202, a: -113, s: 20 }, { r: 182, a: 82, s: 28 }, { r: 172, a: 116, s: 16 }, { r: 202, a: 56, s: 18 }];
const COLORS = ['#F2A88E', '#9CC28F', '#E9C46A', '#A9C6E8', '#D7B9E8', '#F5C6A5', '#FBD6E5', '#CDEDEA', '#FFE7A8'];
const DEMO_GUESTS = [
  { id: 'g1', gender: 'f', name: 'נועה כהן', status: 'looking', fact: 'יודעת לפתוח בקבוק עם נעל', insta: 'noa_k', table_no: 4 },
  { id: 'g2', gender: 'm', name: 'איתי ברק', status: 'dance', fact: 'נרדם פעם בשמירה. בעמידה.', insta: 'itay.b', table_no: 7 },
  { id: 'g3', gender: 'f', name: 'דודה מרים', status: 'taken', fact: 'הביאה עוגה. כן, לאולם.', insta: '', table_no: 1 },
  { id: 'g4', gender: 'f', name: 'עומר שגיא', status: 'looking', fact: 'יודעת את כל השירים של עומר אדם. לא בגאווה.', insta: 'omer_s', table_no: 4 },
  { id: 'g5', gender: 'f', name: 'שירה לוי', status: 'hidden', fact: 'באה בשביל הקינוחים, נשארת בשביל הדיג׳יי', insta: 'shira.l', table_no: 9 },
  { id: 'g6', gender: 'm', name: 'יונתן גל', status: 'complicated', fact: 'רוקד רק אחרי הכוס השלישית', insta: 'yoni.g', table_no: 7 }
];

const svg = (w, d, sw) => '<svg width="' + w + '" height="' + w + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const ICON = {
  back: svg(20, '<path d="M9 6l6 6-6 6"/>'),
  close: svg(18, '<path d="M6 6l12 12M18 6L6 18"/>', 2.2),
  cam: svg(20, '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  mic: svg(20, '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  stop: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
  play: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
  pause: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>',
  trash: svg(18, '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  plus: svg(22, '<path d="M12 5v14M5 12h14"/>', 2.2),
  chat: svg(22, '<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z"/>'),
  send: svg(22, '<path d="M4 12h14M11 5l-7 7 7 7"/>'),
  insta: svg(20, '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor"/>'),
  wall: svg(26, '<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z"/>'),
  who: svg(26, '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14.5a5 5 0 0 1 4.5 5"/>'),
  album: svg(26, '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-9 8"/>'),
  clock: svg(22, '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  bell: svg(22, '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
  share: svg(18, '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/>'),
  dots: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="19" r="2" fill="currentColor"/></svg>',
  me: svg(26, '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>')
};

/* ---------- helpers ---------- */
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const digits = (v) => String(v || '').replace(/\D/g, '');
const sel = (on) => on ? 'sel-on' : 'sel-base';
const GW = { 'את/ה': ['אתה', 'את'], 'שאת/ה': ['שאתה', 'שאת'], 'רווק/ה': ['רווק', 'רווקה'], 'אורח/ת': ['אורח', 'אורחת'], 'מסתורי/ת': ['מסתורי', 'מסתורית'], 'ופתוח/ה': ['ופתוח', 'ופתוחה'], 'תפוס/ה': ['תפוס', 'תפוסה'], 'מאחל/ת': ['מאחל', 'מאחלת'], 'זה/זו': ['זה', 'זו'], 'סיפר/ה': ['סיפר', 'סיפרה'], 'תן/י': ['תן', 'תני'], 'כשתחזור/י': ['כשתחזור', 'כשתחזרי'], 'דלג/י': ['דלג', 'דלגי'], 'ביישן/ית': ['ביישן', 'ביישנית'], 'שכותב/ת': ['שכותב', 'שכותבת'], 'ראשון/ה': ['ראשון', 'ראשונה'], 'הראשון/ה': ['הראשון', 'הראשונה'], 'מקבל/ת': ['מקבל', 'מקבלת'], 'יודע/ת': ['יודע', 'יודעת'], 'תבחר/י': ['תבחר', 'תבחרי'], 'שנתקע/ה': ['שנתקע', 'שנתקעה'], 'מישהו/י': ['מישהו', 'מישהי'], 'בוא/י': ['בוא', 'בואי'], 'תגריל/י': ['תגריל', 'תגרילי'], 'קיבל/ה': ['קיבל', 'קיבלה'], 'נדנד/ה': ['נדנד', 'נדנדה'], 'שלו/שלה': ['שלו', 'שלה'], 'אצלו/אצלה': ['אצלו', 'אצלה'], 'ירצה/תרצה': ['ירצה', 'תרצה'], 'יפתח/תפתח': ['יפתח', 'תפתח'], 'תראה/י': ['תראה', 'תראי'], 'תקליט/י': ['תקליט', 'תקליטי'], 'תכתוב/י': ['תכתוב', 'תכתבי'], 'יושב/ת': ['יושב', 'יושבת'], 'מכיר/ה': ['מכיר', 'מכירה'], 'הגיב/ה': ['הגיב', 'הגיבה'], 'שלח/ה': ['שלח', 'שלחה'], 'תוסיף/י': ['תוסיף', 'תוסיפי'], 'תעזור/י': ['תעזור', 'תעזרי'], 'תזכה/י': ['תזכה', 'תזכי'], 'שדכן/ית': ['שדכן', 'שדכנית'], 'תפספס/י': ['תפספס', 'תפספסי'] };
const GRE = new RegExp('(^|[^\\u0590-\\u05FF])(' + Object.keys(GW).sort((a, b) => b.length - a.length).map((k) => k.replace('/', '\\/')).join('|') + ')(?![\\u0590-\\u05FF])', 'g');
const gx = (str, g) => (g === 'm' || g === 'f') ? String(str).replace(GRE, (m, pre, w) => pre + GW[w][g === 'm' ? 0 : 1]) : String(str);
const gOther = (str, g) => gx(str, g).replace(/\//g, '\u2060/');
const nm = () => S.name.trim();
const me = () => D.guests.find((g) => g.id === D.meId) || null;
const guest = (id) => D.guests.find((g) => g.id === id) || null;
const first = (g) => String((g && g.name) || '').split(' ')[0];
const ini = (g) => String((g && g.name) || '?').trim().charAt(0) || '?';
const colorOf = (id) => { let h = 0; String(id || '').split('').forEach((c) => { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return COLORS[h % COLORS.length]; };
const igHandle = (v) => String(v || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '').slice(0, 30);
const fmtSecs = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function ago(ts) {
  const d = new Date(ts), m = Math.floor((Date.now() - d) / 60000);
  if (!(m >= 0)) return '';
  if (m < 1) return 'עכשיו';
  if (m < 60) return 'לפני ' + m + ' דק׳';
  if (m < 120) return 'לפני שעה';
  return d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
}
function pos(r, a, off) {
  const rad = a * Math.PI / 180;
  const x = Math.round(r * Math.cos(rad)) + (off ? off.x : 0), y = Math.round(r * Math.sin(rad)) + (off ? off.y : 0);
  return 'transform:translate(calc(-50% + ' + x + 'px), calc(-50% + ' + y + 'px))';
}

/* media refs: "media/<path>" is public, "private/<path>" needs a signed link; blob:/http are used as they are */
const SIGNED = {};
function mediaUrl(ref) {
  if (!ref) return '';
  if (/^(blob:|data:|https?:)/.test(ref)) return ref;
  if (!REMOTE) return '';
  const i = ref.indexOf('/'), bucket = ref.slice(0, i), path = ref.slice(i + 1);
  if (bucket === 'media') return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
  return SIGNED[ref] || '';
}
async function signPrivate() {
  if (!REMOTE) return;
  const want = [];
  D.posts.forEach((p) => [p.photo_path, p.audio_path].forEach((r) => { if (r && r.indexOf('private/') === 0 && !SIGNED[r]) want.push(r.slice(8)); }));
  if (!want.length) return;
  const { data } = await sb.storage.from('private').createSignedUrls(want, 60 * 60 * 24);
  (data || []).forEach((d) => { if (d.signedUrl) SIGNED['private/' + d.path] = d.signedUrl; });
}

const RING = { taken: '#D9363E', looking: '#2E9E5B', dance: '#2E9E5B' };
const ring = (status) => RING[status] ? 'box-shadow:0 0 0 3px ' + RING[status] + ';' : '';
function av(g, size, font, extra) {
  const u = g && mediaUrl(g.photo_url);
  return '<div class="avatar" style="width:' + size + 'px;height:' + size + 'px;font-size:' + font + 'px;background:' + (u ? '#EDE4DA' : colorOf(g && g.id)) + ';' + ring(g && g.status) + (extra || '') + '">' +
    (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : esc(ini(g))) + '</div>';
}
function myAvatar(size, font) {
  const g = me(), u = S.selfieUrl || (g && mediaUrl(g.photo_url));
  const st = S.screen === 'signup' ? S.status : (g && g.status);
  const rc = RING[st] ? 'border-color:' + RING[st] : '';
  if (u) return '<div class="avatar on" style="width:' + size + 'px;height:' + size + 'px;' + rc + '"><img src="' + esc(u) + '" alt="הסלפי שלך"></div>';
  return '<div class="avatar off" style="width:' + size + 'px;height:' + size + 'px;font-size:' + font + 'px;' + (RING[st] ? 'box-shadow:0 0 0 4px ' + RING[st] : '') + '">' + esc(nm() ? nm().charAt(0) : '📷') + '</div>';
}

/* ---------- data rows ---------- */
const KEY = {
  guests: (r) => r.id, posts: (r) => r.id, messages: (r) => r.id,
  reactions: (r) => r.post_id + '|' + r.guest_id + '|' + r.kind,
  nudges: (r) => r.from_id + '|' + r.to_id,
  announcements: (r) => r.id, schedule: (r) => r.id
};
function upsertRow(t, row) {
  if (!row) return;
  if (t === 'posts' && row.hidden && !D.admin) return removeRow(t, row);
  const k = KEY[t](row), i = D[t].findIndex((r) => KEY[t](r) === k);
  if (i === -1) D[t].push(row); else D[t][i] = Object.assign({}, D[t][i], row);
}
function removeRow(t, row) { const k = KEY[t](row); D[t] = D[t].filter((r) => KEY[t](r) !== k); }

/* ---------- data layer ---------- */
const GCOLS = 'id,name,gender,insta,status,fact,photo_url,table_no,created_at';
function uid8() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function extOf(type) { return /mp4|m4a|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : /mpeg/.test(type) ? 'mp3' : /webm/.test(type) ? 'webm' : 'jpg'; }

const DB = {
  ch: null,
  async boot() {
    if (!REMOTE) {
      D.schedule = [['12:00', 'קבלת פנים', 'אוכל קטן, חיבוקים גדולים'], ['13:00', 'חופה', 'תפסו מקום, ותכינו טישו'], ['13:45', 'אוכל', 'מה שבצלחת נשאר בצלחת'], ['15:00', 'רחבה', 'הדיג׳יי כבר מחכה לכם'], ['18:00', 'הסעות חזרה', 'תל אביב · חיפה']].map((x, i) => ({ id: 's' + i, at: x[0], title: x[1], sub: x[2] }));
      D.guests = DEMO_GUESTS.map((g) => Object.assign({ created_at: new Date().toISOString(), photo_url: null }, g));
      const saved = store.get('demo', null);
      if (saved) { D.meId = 'me'; D.guests.unshift(saved); fillFromMe(); }
      return;
    }
    const { data } = await sb.auth.getSession();
    if (!data.session) return;
    D.uid = data.session.user.id;
    const r = await sb.from('guests').select(GCOLS).eq('user_id', D.uid).maybeSingle();
    if (r.data) { D.meId = r.data.id; upsertRow('guests', r.data); await this.loadAll(); }
  },
  async ensureSession() {
    if (!REMOTE || D.uid) return;
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) throw error;
    D.uid = data.user.id;
  },
  async register() {
    const p = { name: nm(), phone: digits(S.phone), gender: S.gender || null, table: TABLE };
    if (!REMOTE) {
      const row = { id: 'me', name: p.name, gender: p.gender, insta: '', status: 'hidden', fact: '', photo_url: null, table_no: TABLE, created_at: new Date().toISOString() };
      D.meId = 'me'; D.guests = D.guests.filter((g) => g.id !== 'me'); D.guests.unshift(row);
      store.set('demo', row); store.set('phone', p.phone);
      return;
    }
    await this.ensureSession();
    const { data, error } = await sb.rpc('register_guest', { p_name: p.name, p_phone: p.phone, p_gender: p.gender || '', p_table: p.table });
    if (error) throw error;
    D.meId = data; store.set('phone', p.phone);
    await this.loadAll();
  },
  async claim(phone) {
    if (!REMOTE) {
      const saved = store.get('demo', null);
      if (saved && store.get('phone', '') === phone) { D.meId = 'me'; if (!guest('me')) D.guests.unshift(saved); fillFromMe(); return true; }
      return false;
    }
    await this.ensureSession();
    const { data, error } = await sb.rpc('claim_guest', { p_phone: phone });
    if (error) throw error;
    if (!data) return false;
    D.meId = data; store.set('phone', phone);
    await this.loadAll(); fillFromMe();
    return true;
  },
  async updateMe(fields) {
    if (!REMOTE) { const g = me(); Object.assign(g, fields); store.set('demo', g); return; }
    const { data, error } = await sb.from('guests').update(fields).eq('id', D.meId).select(GCOLS).single();
    if (error) throw error;
    upsertRow('guests', data);
  },
  async upload(blob, bucket, ext) {
    if (!REMOTE) return URL.createObjectURL(blob);
    const path = D.uid + '/' + uid8() + '.' + ext;
    const { error } = await sb.storage.from(bucket).upload(path, blob, { contentType: blob.type || undefined, upsert: false, cacheControl: '31536000' });
    if (error) throw error;
    return bucket + '/' + path;
  },
  async createPost(o) {
    const bucket = o.priv ? 'private' : 'media';
    const photo_path = o.photo ? await this.upload(o.photo, bucket, 'jpg') : null;
    const audio_path = o.audio ? await this.upload(o.audio, bucket, extOf(o.audio.type)) : null;
    const row = { guest_id: D.meId, body: o.body || null, photo_path, audio_path, audio_secs: o.secs || null, priv: !!o.priv };
    if (!REMOTE) { upsertRow('posts', Object.assign({ id: 'p' + uid8(), hidden: false, created_at: new Date().toISOString() }, row)); return; }
    const { data, error } = await sb.from('posts').insert(row).select().single();
    if (error) throw error;
    if (o.priv) {
      if (photo_path) SIGNED[photo_path] = URL.createObjectURL(o.photo);
      if (audio_path) SIGNED[audio_path] = URL.createObjectURL(o.audio);
    }
    upsertRow('posts', data);
  },
  async deletePost(id) {
    const p = D.posts.find((x) => x.id === id);
    removeRow('posts', { id });
    if (!REMOTE) return;
    const { error } = await sb.from('posts').delete().eq('id', id);
    if (error) { if (p) upsertRow('posts', p); throw error; }
  },
  async toggleReaction(post_id, kind) {
    const row = { post_id, guest_id: D.meId, kind, created_at: new Date().toISOString() };
    const had = D.reactions.some((r) => KEY.reactions(r) === KEY.reactions(row));
    if (had) removeRow('reactions', row); else upsertRow('reactions', row);
    if (!REMOTE) return;
    const q = had ? sb.from('reactions').delete().match({ post_id, guest_id: D.meId, kind }) : sb.from('reactions').insert({ post_id, guest_id: D.meId, kind });
    const { error } = await q;
    if (error) { if (had) upsertRow('reactions', row); else removeRow('reactions', row); throw error; }
  },
  async nudge(to_id) {
    const row = { from_id: D.meId, to_id, created_at: new Date().toISOString() };
    upsertRow('nudges', row);
    if (!REMOTE) {
      if (to_id === 'g1' || to_id === 'g4') setTimeout(() => applyRT('nudges', { eventType: 'INSERT', new: { from_id: to_id, to_id: D.meId, created_at: new Date().toISOString() } }), 900);
      return;
    }
    const { error } = await sb.from('nudges').insert({ from_id: D.meId, to_id });
    if (error && error.code !== '23505') { removeRow('nudges', row); throw error; }
  },
  async send(to_id, body) {
    if (!REMOTE) {
      upsertRow('messages', { id: 'm' + uid8(), from_id: D.meId, to_id, body, created_at: new Date().toISOString() });
      const mine = D.messages.filter((m) => m.from_id === D.meId && m.to_id === to_id).length;
      if (mine === 1) setTimeout(() => applyRT('messages', { eventType: 'INSERT', new: { id: 'm' + uid8(), from_id: to_id, to_id: D.meId, body: 'יאללה, אחרי החופה בבר', created_at: new Date().toISOString() } }), 1400);
      return;
    }
    const { data, error } = await sb.from('messages').insert({ from_id: D.meId, to_id, body }).select().single();
    if (error) throw error;
    upsertRow('messages', data);
  },
  async loadAll() {
    if (!REMOTE) return;
    const [g, p, r, n, m, a, an, sc] = await Promise.all([
      sb.from('guests').select(GCOLS).order('created_at'),
      sb.from('posts').select('*').order('created_at', { ascending: false }).limit(800),
      sb.from('reactions').select('post_id,guest_id,kind,created_at'),
      sb.from('nudges').select('*'),
      sb.from('messages').select('*').order('created_at').limit(2000),
      sb.rpc('is_admin'),
      sb.from('announcements').select('*').order('created_at', { ascending: false }).limit(20),
      sb.from('schedule').select('*')
    ]);
    if (an.data) D.announcements = an.data;
    if (sc.data) D.schedule = sc.data;
    D.admin = !!a.data;
    if (g.data) D.guests = g.data;
    if (p.data) { D.posts = []; p.data.forEach((row) => upsertRow('posts', row)); }
    if (r.data) D.reactions = r.data;
    if (n.data) D.nudges = n.data;
    if (m.data) D.messages = m.data;
    await signPrivate();
    this.subscribe();
  },
  async refreshPosts() {
    if (!REMOTE || !D.meId) return;
    const { data } = await sb.from('posts').select('*').order('created_at', { ascending: false }).limit(800);
    if (!data) return;
    D.posts = []; data.forEach((row) => upsertRow('posts', row));
    await signPrivate(); scheduleRender();
  },
  subscribe() {
    if (!REMOTE || this.ch) return;
    let c = sb.channel('wedding-live');
    ['guests', 'posts', 'reactions', 'nudges', 'messages', 'announcements', 'schedule'].forEach((t) => {
      c = c.on('postgres_changes', { event: '*', schema: 'public', table: t }, (p) => applyRT(t, p));
    });
    this.ch = c.subscribe();
    setInterval(() => this.refreshPosts(), 45000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.loadAll().then(scheduleRender).catch(() => {}); });
  }
};

function applyRT(t, p) {
  if (p.eventType === 'DELETE') removeRow(t, p.old || {});
  else upsertRow(t, p.new);
  if (t === 'nudges' && p.eventType === 'INSERT' && p.new.to_id === D.meId) onNudgeIn(p.new.from_id);
  if (t === 'posts' && p.eventType !== 'DELETE') { signPrivate().then(scheduleRender); return; }
  scheduleRender();
}
function onNudgeIn(from) {
  const seen = store.get('seenNudges', {});
  if (seen[from]) return;
  seen[from] = 1; store.set('seenNudges', seen);
  if (!S.chatWith) S.matchWith = from;
}
function fillFromMe() {
  const g = me(); if (!g) return;
  S.name = g.name || ''; S.gender = g.gender || ''; S.insta = g.insta ? '@' + g.insta : ''; S.status = g.status || 'hidden'; S.fact = g.fact || '';
  S.phone = store.get('phone', '');
}

/* ---------- unread chats ---------- */
function canChat(id) { return D.nudges.some((n) => n.from_id === id && n.to_id === D.meId) || D.messages.some((m) => m.from_id === id && m.to_id === D.meId) || D.messages.some((m) => m.from_id === D.meId && m.to_id === id); }
function unread(id) { const last = store.get('read', {})[id] || ''; return D.messages.some((m) => m.from_id === id && m.to_id === D.meId && m.created_at > last); }
function markRead(id) { const r = store.get('read', {}); r[id] = new Date(Date.now() + 1000).toISOString(); store.set('read', r); }
function chatPeople() {
  const ids = new Set();
  D.messages.forEach((m) => { if (m.from_id === D.meId) ids.add(m.to_id); if (m.to_id === D.meId) ids.add(m.from_id); });
  D.nudges.forEach((n) => { if (n.to_id === D.meId) ids.add(n.from_id); });
  return [...ids].map(guest).filter(Boolean);
}

/* ---------- views ---------- */
function vSplash() {
  return '<section class="screen splash"><img src="' + LOGO + '" alt="הלוגו של סתיו ועדן" style="width:72px;height:64px;object-fit:contain"></section>';
}
function vSetupError() {
  return '<section class="screen splash" style="padding:32px;text-align:center;gap:12px"><h2 class="h2">אוי, הקליטה פה עושה בעיות</h2><p class="sub">לא הצלחנו להתחבר. בדקו שיש אינטרנט ורעננו את העמוד.</p><button class="btn" data-act="reload" style="max-width:260px">לרענן</button></section>';
}
function vWelcome() {
  const rings = [300, 380, 460].map((d) => '<span style="width:' + d + 'px;height:' + d + 'px;margin:' + (-d / 2) + 'px 0 0 ' + (-d / 2) + 'px"></span>').join('');
  const emo = ORBIT.map((o, i) => '<span class="emo" data-drag="' + i + '" aria-hidden="true" style="' + pos(o.r, o.a, S.offsets[i]) + '"><span style="font-size:' + o.s + 'px;--dur:' + (3 + i * .35).toFixed(2) + 's;--delay:' + o.d + 's">' + o.e + '</span></span>').join('');
  const sp = SPARKS.map((o, i) => '<span class="spark" aria-hidden="true" style="' + pos(o.r, o.a) + '"><span style="font-size:' + o.s + 'px;--dur:' + (2.2 + (i % 4) * .5) + 's;--delay:' + (i * .35).toFixed(2) + 's">✦</span></span>').join('');
  return '<section class="screen welcome">' +
    '<div class="daterow"><div class="date">28.05.27 · ערוגות בושם' + (TABLE ? ' · שולחן ' + TABLE : '') + '</div><img class="logo" src="' + LOGO + '" alt="הלוגו של סתיו ועדן"></div>' +
    '<h1 class="h1">סתיו ועדן<br>מתחתנים!</h1>' +
    '<p class="lede">לא להתעצל, דקה אחת של מילוי מבטיחים 😉</p>' +
    '<div class="orbit"><div class="stage"><div class="rings" aria-hidden="true">' + rings + '</div>' +
      '<div class="photo"><img src="' + PHOTO + '" alt="סתיו ועדן עם הכלב, יושבים על מדרגות מול דלת כחולה"></div>' + emo + sp + '</div></div>' +
    '<button class="btn" id="startBtn" data-act="start">יאללה, בוא נתחיל</button>' +
    '<button class="btn2" data-act="toLogin">כבר נרשמתי, תכניסו אותי</button>' +
  '</section>';
}
function vLogin() {
  const ok = digits(S.loginPhone).length >= 9;
  return '<section class="screen">' +
    '<div class="topbar"><button class="iconbtn" data-act="go" data-arg="welcome" aria-label="חזרה">' + ICON.back + '</button></div>' +
    '<div class="body">' +
      '<h2 class="h2">היי, חזרת! 👋</h2>' +
      '<p class="sub">תן/י את הטלפון שנרשמת איתו ונמצא אותך.</p>' +
      '<div class="field"><label for="lph">טלפון</label><input id="lph" class="input ltr' + (S.loginErr ? ' err' : '') + '" type="tel" inputmode="numeric" autocomplete="tel" placeholder="050-0000000" data-field="loginPhone" value="' + esc(S.loginPhone) + '"></div>' +
      (S.loginErr ? '<div class="alert" role="alert"><b>המספר הזה לא מוכר לנו</b><div class="sub sm">אולי נרשמת עם מספר אחר? או שבעצם עוד לא נרשמת (קורה לטובים ביותר).</div><button class="outline" style="align-self:flex-start;height:44px;font-size:15px;padding:0 16px" data-act="registerFromLogin">להירשם עכשיו</button></div>' : '') +
    '</div>' +
    '<div class="foot"><button class="btn" data-act="login" aria-disabled="' + (!ok || S.busy) + '">' + (S.busy ? 'מחפשים...' : 'תכניסו אותי') + '</button></div>' +
  '</section>';
}

function prefillFromRsvp() {
  const r = store.get('rsvp', null);
  if (!r || D.meId) return;
  if (!S.name && r.name) S.name = String(r.name).slice(0, 60);
  if (!S.phone && r.phone) S.phone = r.phone;
  S.fromRsvp = !!r.name;
}
function canNext() {
  if (S.busy || S.selfieBusy) return false;
  return nm().length > 0 && (S.editing || !!D.meId || digits(S.phone).length >= 9);
}
function vSignup() {
  const ed = S.editing || !!D.meId;
  const body = (S.fromRsvp && !ed ? '<p class="sub sm" style="margin:0">מאישור ההגעה שלך. נשאר רק סלפי והסטטוס לערב.</p>' : '') +
    '<div class="selfiewrap"><button class="selfie" data-act="pickSelfie" aria-label="צילום או העלאה של סלפי">' + myAvatar(116, 44) + '<span class="selfiecam" aria-hidden="true">' + ICON.cam + '</span></button>' +
      '<div class="hint">' + (S.selfieBusy ? 'מעלים את הסלפי...' : 'סלפי, שיזהו אותך ליד הבר (לא חובה)') + '</div></div>' +
    '<div class="field"><label for="nm">שם מלא</label><input id="nm" class="input" type="text" autocomplete="name" maxlength="60" placeholder="לא הכינוי מהצבא, בבקשה" data-field="name" value="' + esc(S.name) + '"></div>' +
    (ed ? '' : '<div class="field"><label for="ph">טלפון</label><input id="ph" class="input ltr' + (S.regErr ? ' err' : '') + '" type="tel" inputmode="numeric" autocomplete="tel" placeholder="050-0000000" data-field="phone" value="' + esc(S.phone) + '"><div class="hint">ככה נזהה אותך אם תחליפו טלפון. בלי ספאם, מבטיחים.</div></div>') +
    (S.regErr ? '<div class="alert" role="alert"><b>המספר הזה כבר רשום</b><div class="sub sm">זה/זו את/ה? אפשר פשוט להיכנס איתו.</div><button class="outline" style="align-self:flex-start;height:44px;font-size:15px;padding:0 16px" data-act="loginWithPhone">להיכנס עם המספר הזה</button></div>' : '') +
    '<div class="field"><div class="lbl">איך לפנות אליך?</div><div class="chips">' + [['f', 'בת'], ['m', 'בן'], ['x', 'לא רוצה להגדיר']].map((o) => '<button class="chip ' + sel(S.gender === o[0]) + '" data-act="gender" data-arg="' + o[0] + '" aria-pressed="' + (S.gender === o[0]) + '">' + o[1] + '</button>').join('') + '</div></div>' +
    '<div class="field"><div class="lbl">הסטטוס שלך לערב</div><div class="chips">' + ['hidden', 'looking', 'dance', 'taken', 'complicated'].map((id) => '<button class="chip ' + sel(S.status === id) + '" data-act="status" data-arg="' + id + '" aria-pressed="' + (S.status === id) + '">' + (RING[id] ? '<i class="sdot" style="background:' + RING[id] + '"></i>' : '') + STATUS[id] + '</button>').join('') + '</div><div class="hint">רווקים מקבלים מסגרת ירוקה, תפוסים אדומה. ברירת המחדל: סודי, אף דודה לא תדע.</div></div>' +
    '<div class="field"><label for="ig">אינסטגרם (לא חובה)</label><input id="ig" class="input ltr" type="text" autocapitalize="off" autocorrect="off" placeholder="@username" data-field="insta" value="' + esc(S.insta) + '"></div>' +
    '<div class="field"><label for="ff">עובדה מוזרה עליך (לא חובה)</label><input id="ff" class="input" type="text" maxlength="140" placeholder="ניצחתי את סבא בשש-בש. פעם אחת." data-field="fact" value="' + esc(S.fact) + '"></div>';
  return '<section class="screen">' +
    '<div class="topbar"><button class="iconbtn" data-act="back" aria-label="חזרה">' + ICON.back + '</button><h2 class="h2" style="font-size:26px">' + (S.editing ? 'עריכת פרופיל' : S.fromRsvp ? 'היי ' + esc(nm().split(' ')[0]) + ', זיהינו אותך 💌' : 'דקה ואת/ה בפנים 🙋') + '</h2></div>' +
    '<div class="body" data-keep="signup">' + body + '</div>' +
    '<div class="foot"><button class="btn" data-act="next" aria-disabled="' + (!canNext()) + '">' + (S.busy ? 'רגע...' : S.editing ? 'שמירה' : 'סיימתי, תכניסו אותי!') + '</button></div>' +
  '</section>';
}
const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
function vA2hs() {
  if (!S.a2hs) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const steps = ios
    ? ['לוחצים על כפתור השיתוף ' + ICON.share + ' בסרגל של ספארי', 'גוללים ובוחרים <b>הוספה למסך הבית</b>', 'לוחצים <b>הוספה</b>, וזהו']
    : ['לוחצים על ' + ICON.dots + ' למעלה בכרום', 'בוחרים <b>הוספה למסך הבית</b> או <b>התקנת אפליקציה</b>', 'מאשרים, וזהו'];
  return '<div class="scrim" data-close="a2hs"><div class="sheet" role="dialog" aria-label="הוספה למסך הבית"><div class="hd"><b>📲 שימו אותנו במסך הבית</b><button class="iconbtn" data-act="closeA2hs" aria-label="סגירה">' + ICON.close + '</button></div>' +
    '<p class="sub" style="margin:0">ככה חוזרים לקיר בלחיצה אחת כל הערב, בלי לחפש שוב את הברקוד.</p>' +
    '<ol class="steps">' + steps.map((s) => '<li>' + s + '</li>').join('') + '</ol>' +
    (REMOTE && VAPID ? '<p class="note" style="margin:0">אחרי זה פותחים מהמסך הבית ומפעילים התראות, ככה לא מפספסים נדנוד או הודעה מסתיו ועדן 🔔</p>' : '') +
    (installEvt ? '<button class="btn" data-act="install">להוסיף עכשיו</button><button class="textbtn" data-act="closeA2hs">אחר כך</button>' : '<button class="btn" data-act="closeA2hs">הבנתי, יאללה לקיר</button>') +
  '</div></div>';
}

/* notifications and chats */
function notifs() {
  const out = [];
  D.nudges.forEach((n) => { if (n.to_id === D.meId) out.push({ t: n.created_at, g: n.from_id, kind: 'nudge' }); });
  const mine = new Set(D.posts.filter((p) => p.guest_id === D.meId).map((p) => p.id));
  D.reactions.forEach((r) => { if (mine.has(r.post_id) && r.guest_id !== D.meId) out.push({ t: r.created_at, g: r.guest_id, kind: 'react', k: r.kind }); });
  return out.filter((n) => guest(n.g)).sort((a, b) => String(b.t || '').localeCompare(String(a.t || '')));
}
const newNotifs = () => { const seen = store.get('notifSeen', ''); return notifs().filter((n) => String(n.t || '') > seen).length; };
const unreadChats = () => chatPeople().filter((g) => unread(g.id)).length;
function vPanel() {
  if (!S.panel) return '';
  let body;
  if (S.panel === 'schedule') {
    body = vSchedule();
  } else if (S.panel === 'chats') {
    const people = chatPeople().map((g) => {
      const msgs = D.messages.filter((m) => (m.from_id === g.id && m.to_id === D.meId) || (m.from_id === D.meId && m.to_id === g.id)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
      const last = msgs[msgs.length - 1];
      return { g, last, t: last ? last.created_at : '' };
    }).sort((a, b) => String(b.t).localeCompare(String(a.t)));
    body = people.length ? people.map((x) => '<button class="li" data-act="startChat" data-arg="' + x.g.id + '">' + av(x.g, 52, 22) + '<span class="lt"><b>' + esc(x.g.name) + '</b><small>' + (x.last ? (x.last.from_id === D.meId ? 'את/ה: ' : '') + esc(x.last.body) : esc(first(x.g)) + ' ' + gOther('נדנד/ה', x.g.gender) + ' לך 👉 תגידו שלום') + '</small></span>' + (unread(x.g.id) ? '<span class="dotnew" aria-label="הודעה חדשה"></span>' : '<small class="note">' + (x.t ? ago(x.t) : '') + '</small>') + '</button>').join('')
      : '<div class="empty"><div style="font-size:48px">💬</div><b>עוד אין צ\'אטים</b><span>מנדנדים למישהו ב"מי פה?", ואם יענה, הצ\'אט נפתח כאן.</span><button class="outline" data-act="goWho">למי פה?</button></div>';
  } else {
    const list = notifs();
    const seen = S.panelSeen || '';
    const txt = (n) => { const g = guest(n.g); return n.kind === 'nudge' ? '<b>' + esc(first(g)) + '</b> ' + gOther('נדנד/ה', g.gender) + ' לך 👉' : '<b>' + esc(first(g)) + '</b> ' + gOther('הגיב/ה', g.gender) + ' ' + (REACTS.find((r) => r.k === n.k) || {}).e + ' לברכה שלך'; };
    body = list.length ? list.map((n) => '<button class="li' + (String(n.t || '') > seen ? ' fresh' : '') + '" data-act="openNotif" data-arg="' + n.kind + ':' + n.g + '">' + av(guest(n.g), 48, 20) + '<span class="lt"><span>' + txt(n) + '</span><small>' + ago(n.t) + '</small></span></button>').join('')
      : '<div class="empty"><div style="font-size:48px">🔔</div><b>שקט כאן בינתיים</b><span>נדנודים ותגובות לברכות שלך יופיעו כאן.</span></div>';
  }
  return '<div class="chat" role="dialog" aria-label="' + (S.panel === 'chats' ? 'צ\'אטים' : S.panel === 'schedule' ? 'לו״ז' : 'התראות') + '"><div class="chathd"><button class="iconbtn" data-act="closePanel" aria-label="חזרה">' + ICON.back + '</button><b style="font-family:var(--display);font-weight:400;font-size:24px">' + (S.panel === 'chats' ? 'הצ\'אטים שלך' : S.panel === 'schedule' ? 'מה עכשיו? ⏰' : 'התראות') + '</b></div><div class="msgs list" data-keep="panel">' + body + '</div></div>';
}

/* schedule of the day */
const DAY = '2027-05-28';
const atDate = (hhmm) => new Date(DAY + 'T' + hhmm + ':00+03:00');
function schedNow() {
  const items = D.schedule.slice().sort((a, b) => a.at.localeCompare(b.at));
  if (!items.length) return null;
  const now = Date.now();
  let cur = -1;
  items.forEach((x, i) => { if (atDate(x.at).getTime() <= now) cur = i; });
  const day = now >= atDate('00:00').getTime() && now < atDate('23:59').getTime() + 6 * 3600000;
  return { items, cur, day };
}
function vNowCard() {
  const s = schedNow(); if (!s) return '';
  let main, sub;
  if (!s.day || s.cur === -1) { main = 'הלו״ז של היום'; sub = s.items.slice(0, 3).map((x) => x.at + ' ' + x.title).join(' · '); }
  else { const c = s.items[s.cur], n = s.items[s.cur + 1]; main = 'עכשיו: ' + c.title; sub = n ? 'אחר כך: ' + n.title + ' · ' + n.at : (c.sub || 'תהנו!'); }
  return '<button class="nowcard" data-act="openPanel" data-arg="schedule"><span class="ic" aria-hidden="true">' + ICON.clock + '</span><span class="lt"><b>' + esc(main) + '</b><small>' + esc(sub) + '</small></span><span class="go">לו״ז</span></button>';
}
function vSchedule() {
  const s = schedNow(); if (!s) return '<div class="empty"><b>הלו״ז עוד לא פורסם</b></div>';
  return '<div class="tl">' + s.items.map((x, i) => {
    const st = s.day && s.cur >= 0 ? (i < s.cur ? 'done' : i === s.cur ? 'now' : 'next') : 'next';
    return '<div class="tli ' + st + '"><span class="dot" aria-hidden="true"></span><span class="tm">' + esc(x.at) + '</span><div class="box"><b>' + esc(x.title) + (st === 'now' ? '<span class="nowpill">עכשיו</span>' : '') + '</b>' + (x.sub ? '<small>' + esc(x.sub) + '</small>' : '') + '</div></div>';
  }).join('') + '</div>';
}
function vAnn() {
  const a = D.announcements.slice().sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))[0];
  if (!a || store.get('annDismissed', '') === a.id) return '';
  return '<div class="ann" role="status"><div class="lt"><b>📣 מסתיו ועדן</b><span>' + esc(a.body) + '</span><small>' + ago(a.created_at) + '</small></div><button class="iconbtn" style="background:transparent" data-act="dismissAnn" data-arg="' + a.id + '" aria-label="סגירה">' + ICON.close + '</button></div>';
}

/* notifications on the phone */
const VAPID = CFG.vapidPublicKey || '';
const IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function pushState() {
  if (!REMOTE || !VAPID) return 'unsupported';
  if (IOS && !isStandalone()) return 'need-home';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return S.pushOn ? 'on' : 'off';
}
function b64u(s) { const pad = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); }
async function savePush(sub) { const j = sub.toJSON(); const { error } = await sb.rpc('save_push', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }); if (error) throw error; }
async function enablePush() {
  const st = pushState();
  store.set('askedPush', 1);
  if (st === 'need-home') return set({ pushAsk: false, a2hs: true });
  if (st === 'unsupported') { set({ pushAsk: false }); return toast('הטלפון הזה לא תומך בהתראות מהאפליקציה.'); }
  if (st === 'denied') { set({ pushAsk: false }); return toast('ההתראות חסומות. אפשר לפתוח אותן בהגדרות הטלפון ← התראות.'); }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { set({ pushAsk: false }); return toast('ההתראות לא אושרו. אפשר להפעיל אחר כך מ"אני".'); }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID) });
    await savePush(sub);
    set({ pushOn: true, pushAsk: false });
    toast('התראות פעילות 🔔');
  } catch (e) { set({ pushAsk: false }); toast('לא הצלחנו להפעיל התראות. ' + errText(e)); }
}
function vPushAsk() {
  if (!S.pushAsk) return '';
  return '<div class="scrim" data-close="push"><div class="sheet" role="dialog" aria-label="הפעלת התראות"><div class="hd"><b>🔔 שלא תפספס/י כלום</b><button class="iconbtn" data-act="closePushAsk" aria-label="סגירה">' + ICON.close + '</button></div>' +
    '<p class="sub" style="margin:0">נדנודים, הודעות בצ\'אט, תגובות לברכות שלך ועדכונים מסתיו ועדן (כמו "החופה מתחילה"). גם כשהטלפון בכיס.</p>' +
    '<button class="btn" data-act="enablePush">להפעיל התראות</button><button class="textbtn" data-act="closePushAsk">לא עכשיו</button></div></div>';
}
function vPushRow() {
  const st = pushState();
  if (st === 'unsupported') return '';
  const right = st === 'on' ? '<b>פעילות ✓</b>' : st === 'denied' ? '<b class="note" style="font-size:14px">חסומות בהגדרות הטלפון</b>' : st === 'need-home' ? '<button class="pill" data-act="showA2hs">קודם למסך הבית</button>' : '<button class="pill" data-act="enablePush">' + ICON.bell + 'להפעיל</button>';
  return '<div class="r"><span>התראות</span>' + right + '</div>';
}

/* wall */
function visiblePosts() { return D.posts.filter((p) => D.admin || !p.hidden).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))); }
function vStarters() { return '<div class="starters">' + STARTERS.map((st, i) => '<button class="chip sel-base" data-act="starter" data-arg="' + i + '">' + st.label + '</button>').join('') + '</div>'; }
function vAudio(key, url, secs) {
  const on = S.playing === key;
  return '<div class="audio"><button class="playbtn" data-act="play" data-arg="' + esc(key) + '" data-src="' + esc(url) + '" aria-label="' + (on ? 'עצירה' : 'השמעת ההקלטה') + '">' + (on ? ICON.pause : ICON.play) + '</button><div class="abar"><i data-prog="' + esc(key) + '"></i></div><span class="secs">' + fmtSecs(secs) + '</span></div>';
}
function vPost(p) {
  const g = guest(p.guest_id) || { id: p.guest_id, name: 'אורח' };
  const counts = {}, mine = {};
  D.reactions.forEach((r) => { if (r.post_id === p.id) { counts[r.kind] = (counts[r.kind] || 0) + 1; if (r.guest_id === D.meId) mine[r.kind] = 1; } });
  const photo = mediaUrl(p.photo_path), audio = mediaUrl(p.audio_path);
  return '<article class="post"><div class="who">' + av(g, 40, 17, 'font-family:var(--body);font-weight:700') + '<span><b>' + esc(g.name) + '</b><small>' + ago(p.created_at) + (g.table_no ? ' · שולחן ' + g.table_no : '') + '</small></span>' +
      (p.priv ? '<span class="lockb">🔒 רק לזוג</span>' : '') +
      (p.guest_id === D.meId ? '<button class="del" data-act="delPost" data-arg="' + p.id + '" aria-label="מחיקת הברכה">' + ICON.trash + '</button>' : '') + '</div>' +
    (p.photo_path ? '<button class="pimg" data-act="lightbox" data-arg="' + p.id + '" aria-label="הגדלת התמונה">' + (photo ? '<img src="' + esc(photo) + '" alt="תמונה מ' + esc(first(g)) + '" loading="lazy">' : '<span class="ph" style="height:200px">' + ICON.cam + '</span>') + '</button>' : '') +
    (p.audio_path && audio ? vAudio(p.id, audio, p.audio_secs) : '') +
    (p.body ? '<p>' + esc(p.body) + '</p>' : '') +
    '<div class="reacts">' + REACTS.map((d) => '<button class="react' + (mine[d.k] ? ' on' : '') + '" data-act="react" data-arg="' + p.id + ':' + d.k + '" aria-label="' + d.aria + '" aria-pressed="' + !!mine[d.k] + '">' + d.e + ' <small>' + (counts[d.k] || 0) + '</small></button>').join('') + '</div></article>';
}
function vWall() {
  let h = '';
  const m = me();
  if (S.joined && m) h += '<div class="banner">' + myAvatar(44, 18) + '<div class="t"><b>' + esc(first(m)) + ', את/ה בפנים! 🎉</b><button class="nowrap linkish" data-act="tab" data-arg="who">תראה/י מי עוד פה ←</button></div><button class="iconbtn" style="border:0;background:transparent" data-act="dismissJoined" aria-label="סגירה">' + ICON.close + '</button></div>';
  h += vAnn() + vNowCard();
  const posts = visiblePosts();
  if (!posts.length) {
    h += '<div class="stack" style="gap:14px">' +
      '<div class="hero"><span class="cricket" aria-hidden="true">🦗</span><h3>שקט פה. זה זמני.</h3><div>הקיר הזה מתמלא בברכות, הקלטות ותמונות מהרחבה. כרגע? רק את/ה ואנחנו.</div><b>מי שכותב/ת ראשון/ה מקבל/ת זכויות התרברבות לכל החיים.</b><button class="whitebtn" data-act="openComposer">לכתוב את הברכה הראשונה</button></div>' +
      '<div class="lbl">לא יודע/ת מה לכתוב? תבחר/י פתיח:</div>' + vStarters() +
      '<div class="hint" style="font-weight:500">ככה זה ייראה עוד מעט:</div>' +
      '<div class="ghost" aria-hidden="true"><div class="g"><div class="who"><span class="dot" style="background:#E9C46A"></span>סבתא (דוגמה)</div><div>שתזכו לאהבה גדולה ולמזגן שתמיד עובד.</div><div style="font-size:14px">❤️ 14 &nbsp; 😂 6 &nbsp; 🥹 3</div></div>' +
      '<div class="g"><div class="who"><span class="dot" style="background:#9CC28F"></span>חבר מהצבא (דוגמה)</div><div class="audio" style="pointer-events:none"><span class="playbtn">' + ICON.play + '</span><div class="abar"><i style="width:35%"></i></div><span class="secs">0:24</span></div></div></div>' +
    '</div>';
  } else {
    h += '<div class="stack" style="gap:12px">' +
      '<div class="sechead"><b>ברכות אחרונות</b><span class="note">' + posts.length + (posts.length === 1 ? ' ברכה' : ' ברכות') + '</span></div>' +
      '<div class="feed">' + posts.map(vPost).join('') + '</div>' +
      '<div class="note" style="font-weight:500">עוד פתיחים, למי שנתקע/ה:</div>' + vStarters() + '</div>';
  }
  return h;
}

/* album */
function vAlbum() {
  const photos = visiblePosts().filter((p) => p.photo_path);
  let h = '<div class="sub sm" style="margin-bottom:12px">' + (photos.length ? photos.length + ' תמונות מהערב. תמשיכו לצלם.' : 'עוד אין תמונות. הראשונה עליך 📸') + '</div>';
  h += '<div class="tiles"><button class="tile addtile" data-act="newPhoto" aria-label="הוספת תמונה">' + ICON.plus + '<span>תמונה</span></button>' +
    photos.map((p) => { const u = mediaUrl(p.photo_path); return '<button class="tile" data-act="lightbox" data-arg="' + p.id + '" style="background:' + colorOf(p.id) + '" aria-label="הגדלת התמונה">' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '') + (p.priv ? '<span class="lk" aria-label="רק לזוג">🔒</span>' : '') + '</button>'; }).join('') + '</div>';
  return h;
}

/* who's here */
function vWho() {
  const others = D.guests.filter((g) => g.id !== D.meId);
  const m = me(), myTable = m && m.table_no;
  if (!others.length) return '<div class="stack" style="align-items:center;text-align:center;padding:40px 12px;gap:10px"><div style="font-size:56px">👀</div><h3 class="h2" style="font-size:28px">עוד אין פה אף אחד</h3><p class="sub">את/ה הראשון/ה. תגיד/י לשולחן לסרוק את הברקוד.</p></div>';
  const singles = others.filter((g) => g.status === 'looking');
  const spot = singles.length ? singles[S.spot % singles.length] : null;
  const q = (S.whoQ || '').trim();
  let shown = others;
  if (S.whoFilter === 'single') shown = shown.filter((g) => g.status === 'looking' || g.status === 'dance');
  if (S.whoFilter === 'table') shown = shown.filter((g) => myTable && g.table_no === myTable);
  if (q) shown = shown.filter((g) => String(g.name).indexOf(q) !== -1);
  const filters = [['all', 'כולם'], ['single', 'רווקים']].concat(myTable ? [['table', 'השולחן שלי']] : []);
  return '<div class="sub sm" style="margin-bottom:12px">' + others.length + ' אורחים כבר פה. בוא/י להכיר.<span class="legend"><i class="sdot" style="background:' + RING.looking + '"></i>רווקים <i class="sdot" style="background:' + RING.taken + '"></i>תפוסים</span></div>' +
    (m && m.status === 'taken' ? (spot ? '<div class="spot"><div class="k">שדכן/ית של הערב 💍</div><div class="row">' + av(spot, 72, 30, 'border:3px solid #fff') + '<div><div class="name">' + esc(spot.name) + '</div><div style="font-size:15px">' + gOther('רווק/ה ופתוח/ה', spot.gender) + ' להצעות' + (spot.table_no ? ' · שולחן ' + spot.table_no : '') + '</div></div></div>' +
      '<div style="font-size:16px">אולי תעזור/י לשדך את ' + esc(first(spot)) + '? ככה תזכה/י לשליש בגן עדן... סליחה, נחלוק אותו יחד 😇</div>' +
      '<div class="grid2" style="gap:10px"><button class="spotbtn w" data-act="openGuest" data-arg="' + spot.id + '">בוא/י נראה</button><button class="spotbtn o" data-act="shuffle">תגריל/י עוד</button></div></div>'
      : '<div class="spot"><div class="k">שדכן/ית של הערב 💍</div><div style="font-size:16px">עוד אין פה רווקים לשדך. השליש בגן עדן יחכה לך אחרי החופה 😇</div><button class="spotbtn w" data-act="shuffle">לבדוק שוב</button></div>') : (
    spot ? '<div class="spot"><div class="k">' + gOther('מישהו/י', spot.gender) + ' שכדאי להכיר הערב 💘</div><div class="row">' + av(spot, 72, 30, 'border:3px solid #fff') + '<div><div class="name">' + esc(spot.name) + '</div><div style="font-size:15px">' + (spot.fact ? '"' + esc(spot.fact) + '"' : (spot.table_no ? 'שולחן ' + spot.table_no : '')) + '</div></div></div>' +
      '<div class="grid2" style="gap:10px"><button class="spotbtn w" data-act="openGuest" data-arg="' + spot.id + '">בוא/י נראה</button><button class="spotbtn o" data-act="shuffle">תגריל/י עוד</button></div></div>' : '<div class="spot"><div class="k">מישהו/י שכדאי להכיר הערב 💘</div><div style="font-size:16px">' + (others.some((g) => g.status === 'dance') ? 'יש פה רווקים, אבל כרגע כולם באו רק לרקוד 💃 עוד אין מי שפתוח להצעות. תבדקו שוב אחרי החופה 😉' : 'עוד אין פה רווקים שפתוחים להצעות. תבדקו שוב אחרי החופה 😉') + '</div><button class="spotbtn w" data-act="shuffle">לבדוק שוב</button></div>')) +
    '<div class="filters">' + filters.map((f) => '<button class="chip ' + sel(S.whoFilter === f[0]) + '" data-act="whoFilter" data-arg="' + f[0] + '" aria-pressed="' + (S.whoFilter === f[0]) + '">' + f[1] + '</button>').join('') + '</div>' +
    '<div class="searchbox" style="margin-top:0"><input id="whoq" class="input" type="search" placeholder="חיפוש לפי שם" data-field="whoQ" value="' + esc(S.whoQ || '') + '" aria-label="חיפוש אורח לפי שם"></div>' +
    (shown.length ? '<div class="grid2">' + shown.map((g) => '<button class="guest" data-act="openGuest" data-arg="' + g.id + '"><div style="position:relative">' + av(g, 68, 28) + (D.nudges.some((n) => n.from_id === D.meId && n.to_id === g.id) ? '<span class="wave" aria-hidden="true">👉</span>' : '') + '</div><span class="nm">' + esc(g.name) + '</span>' + (g.status !== 'hidden' ? '<span class="tag">' + gOther(STATUS[g.status], g.gender) + '</span>' : '') + '<span class="fact">' + esc(g.fact || (g.table_no ? 'שולחן ' + g.table_no : '')) + '</span></button>').join('') + '</div>'
      : '<div class="sub" style="text-align:center;color:var(--muted);padding:40px 0">אין פה אף אחד כזה. עדיין.</div>');
}

/* me */
function vMe() {
  const m = me() || {};
  return '<div class="profile">' + myAvatar(104, 44) + '<div style="font-size:24px;font-weight:700">' + esc(m.name || 'אורח/ת מסתורי/ת') + '</div>' +
      (m.status && m.status !== 'hidden' ? '<div class="tag" style="font-size:14px;padding:6px 14px;font-weight:500">' + STATUS[m.status] + '</div>' : '') +
      '<div style="text-align:center">"' + esc(m.fact || 'עוד לא סיפרת עובדה מוזרה. חבל.') + '"</div></div>' +
    '<div class="rows"><div class="r"><span>שולחן</span><b>' + (m.table_no ? m.table_no : 'סרקו את הברקוד בשולחן') + '</b></div>' +
      '<div class="r"><span>טלפון</span><b dir="ltr">' + esc(store.get('phone', '') || 'לא צוין') + '</b></div>' +
      '<div class="r"><span>אינסטגרם</span><b dir="ltr">' + esc(m.insta ? '@' + m.insta : 'לא צוין') + '</b></div>' + vPushRow() + '</div>' +
    '<div class="grid2" style="margin-top:14px;gap:10px"><button class="outline" data-act="edit">עריכת פרופיל</button><button class="outline" data-act="pickSelfie">' + ICON.cam + 'סלפי חדש</button></div>' +
    (REMOTE ? '' : '<p class="note" style="text-align:center;margin-top:14px">מצב הדגמה: הנתונים נשמרים רק בטלפון הזה.</p>');
}

/* overlays */
function vComposer() {
  const ok = (S.draft.trim() || S.draftPhoto || S.draftAudio) && !S.recording && !S.sending;
  let media = '';
  if (S.draftPhoto) media += '<div class="thumb"><img src="' + esc(S.draftPhoto.url) + '" alt="התמונה שצירפת"><button class="rm" data-act="rmPhoto" aria-label="הסרת התמונה">' + ICON.close + '</button></div>';
  if (S.recording) media += '<div class="recrow" role="status"><span class="recdot" aria-hidden="true"></span><b>מקליטים</b><span class="secs" id="rect">0:00</span><span style="flex:1"></span><button class="tool rec" style="height:44px;padding:0 14px" data-act="stopRec">' + ICON.stop + 'עצירה</button></div>';
  if (S.draftAudio) media += '<div style="display:flex;align-items:center;gap:8px"><div style="flex:1;min-width:0">' + vAudio('draft', S.draftAudio.url, S.draftAudio.secs) + '</div><button class="iconbtn" data-act="rmAudio" aria-label="מחיקת ההקלטה">' + ICON.trash + '</button></div>';
  return '<div class="scrim" data-close="composer"><div class="sheet" role="dialog" aria-label="ברכה לסתיו ועדן"><div class="hd"><b>ברכה לסתיו ועדן</b><button class="iconbtn" data-act="closeComposer" aria-label="סגירה">' + ICON.close + '</button></div>' +
    '<div class="field"><label for="cmp">מה בא לך להגיד? (בלי לחץ, כולם יקראו)</label><textarea id="cmp" class="input" rows="3" maxlength="1000" placeholder="מזל טוב! ו..." data-field="draft">' + esc(S.draft) + '</textarea></div>' +
    media +
    '<div class="tools"><button class="tool' + (S.draftPhoto ? ' on' : '') + '" data-act="newPhoto">' + ICON.cam + 'תמונה</button>' +
      '<button class="tool' + (S.recording ? ' rec' : S.draftAudio ? ' on' : '') + '" data-act="' + (S.recording ? 'stopRec' : 'startRec') + '">' + (S.recording ? ICON.stop + 'עצירה' : ICON.mic + (S.draftAudio ? 'מחדש' : 'הקלטה')) + '</button>' +
      '<button class="tool' + (S.draftPriv ? ' on' : '') + '" data-act="togglePriv" aria-pressed="' + S.draftPriv + '">🔒 רק לזוג</button></div>' +
    (S.draftPriv ? '<div class="note">רק סתיו ועדן יראו את הברכה הזו.</div>' : '') +
    '<button class="btn" style="height:58px;font-size:18px" data-act="publish" aria-disabled="' + !ok + '">' + (S.sending ? 'שולחים...' : S.draftPriv ? 'לשלוח רק להם' : 'לשגר לקיר') + '</button></div></div>';
}
function vGuestSheet() {
  const g = guest(S.guest); if (!g) return '';
  const nudged = D.nudges.some((n) => n.from_id === D.meId && n.to_id === g.id);
  const ig = igHandle(g.insta);
  return '<div class="scrim" data-close="guest"><div class="sheet gsheet" role="dialog" aria-label="' + esc(g.name) + '"><button class="iconbtn" style="align-self:flex-start" data-act="closeGuest" aria-label="סגירה">' + ICON.close + '</button>' +
    av(g, 112, 48) + '<div style="font-size:26px;font-weight:700">' + esc(g.name) + '</div>' +
    '<div class="chips" style="justify-content:center">' + (g.status !== 'hidden' ? '<span class="tag" style="font-size:14px;padding:6px 14px;font-weight:500">' + gOther(STATUS[g.status], g.gender) + '</span>' : '') + (g.table_no ? '<span class="tag" style="font-size:14px;padding:6px 14px;font-weight:500;background:var(--card-solid)">שולחן ' + g.table_no + '</span>' : '') + '</div>' +
    (g.fact ? '<div style="text-align:center;padding:4px 12px">"' + esc(g.fact) + '"</div>' : '') +
    '<div class="grid2" style="width:100%;gap:10px;margin-top:6px">' +
      (canChat(g.id) ? '<button class="wavebtn on" data-act="startChat" data-arg="' + g.id + '">' + ICON.chat + ' לצ\'אט</button>' : '<button class="wavebtn' + (nudged ? ' on' : '') + '" data-act="nudge" data-arg="' + g.id + '"' + (nudged ? ' aria-disabled="true"' : '') + '>' + (nudged ? 'נדנדת ✓' : 'לנדנד 👉') + '</button>') +
      (ig ? '<a class="instabtn" href="https://instagram.com/' + encodeURIComponent(ig) + '" target="_blank" rel="noopener">' + ICON.insta + '<span dir="ltr">@' + esc(ig) + '</span></a>' : '<span class="instabtn" style="background:var(--card-solid);color:var(--muted);font-weight:500">בלי אינסטגרם</span>') + '</div>' +
    (nudged && !canChat(g.id) ? '<div class="sub sm" style="text-align:center">' + esc(first(g)) + ' ' + gOther('קיבל/ה', g.gender) + ' את הנדנוד שלך. עכשיו הכדור ' + gOther('אצלו/אצלה', g.gender) + ': אם ' + gOther('ירצה/תרצה', g.gender) + ', ' + gOther('יפתח/תפתח', g.gender) + ' איתך צ\'אט.</div>' : '') + '</div></div>';
}
function vMatch() {
  const g = guest(S.matchWith); if (!g) return '';
  const ig = igHandle(g.insta);
  return '<div class="match"><div class="box" role="dialog" aria-label="נדנוד">' +
    '<div class="nudgeav">' + av(g, 104, 44, 'border:4px solid #fff') + '<span class="poke" aria-hidden="true">👉</span></div>' +
    '<div class="h2" style="font-size:34px;line-height:1.1">' + esc(first(g)) + ' ' + gOther('נדנד/ה', g.gender) + ' לך</div>' +
    '<div class="sub">' + (g.status !== 'hidden' ? gOther(STATUS[g.status], g.gender) + ' · ' : '') + (g.fact ? '"' + esc(g.fact) + '"' : (g.table_no ? 'שולחן ' + g.table_no : '')) + '</div>' +
    '<button class="btn" style="height:56px;font-size:17px;margin-top:6px" data-act="startChat" data-arg="' + g.id + '">' + ICON.chat + 'להתחיל צ\'אט</button>' +
    (ig ? '<a class="outline" style="width:100%;height:50px;font-size:16px;text-decoration:none;color:var(--ink)" href="https://instagram.com/' + encodeURIComponent(ig) + '" target="_blank" rel="noopener">' + ICON.insta + 'לאינסטגרם ' + gOther('שלו/שלה', g.gender) + '</a>' : '') +
    '<button class="textbtn" data-act="closeMatch">אחר כך</button>' +
    '<div class="note">רק שניכם רואים את זה. אף דודה לא תדע.</div></div></div>';
}
function vChat() {
  const g = guest(S.chatWith); if (!g) return '';
  const msgs = D.messages.filter((m) => (m.from_id === D.meId && m.to_id === g.id) || (m.from_id === g.id && m.to_id === D.meId)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const theyNudged = D.nudges.some((n) => n.from_id === g.id && n.to_id === D.meId);
  const allowed = canChat(g.id);
  return '<div class="chat" role="dialog" aria-label="צ\'אט עם ' + esc(first(g)) + '">' +
    '<div class="chathd"><button class="iconbtn" data-act="closeChat" aria-label="חזרה">' + ICON.back + '</button>' + av(g, 44, 20) + '<div style="flex:1;min-width:0"><b style="font-size:17px">' + esc(g.name) + '</b><div class="note" style="margin:0">' + (g.table_no ? 'שולחן ' + g.table_no : gOther('אורח/ת', g.gender) + ' בחתונה') + '</div></div></div>' +
    '<div class="msgs" data-keep="msgs">' + (theyNudged ? '<div class="sys">' + esc(first(g)) + ' ' + gOther('נדנד/ה', g.gender) + ' לך 👉 תגידו שלום</div>' : '') +
      msgs.map((m) => '<div class="msg ' + (m.from_id === D.meId ? 'me' : 'them') + '">' + esc(m.body) + '</div>').join('') + '</div>' +
    (allowed ? '<div class="chatin"><input id="chatq" class="input" type="text" maxlength="500" placeholder="לכתוב משהו..." data-field="chatDraft" value="' + esc(S.chatDraft) + '" enterkeyhint="send"><button class="sendbtn" data-act="sendChat" aria-label="שליחה" aria-disabled="' + !S.chatDraft.trim() + '">' + ICON.send + '</button></div>'
      : '<div class="note" style="text-align:center;padding:12px 16px 24px">אפשר לכתוב כש' + esc(first(g)) + ' ' + gOther('יפתח/תפתח', g.gender) + ' את הצ\'אט.</div>') + '</div>';
}
function vLightbox() {
  const p = D.posts.find((x) => x.id === S.lightbox); if (!p) return '';
  const g = guest(p.guest_id);
  return '<div class="lightbox" role="dialog" aria-label="תמונה"><button class="iconbtn" data-act="closeLightbox" aria-label="סגירה">' + ICON.close + '</button><img src="' + esc(mediaUrl(p.photo_path)) + '" alt="">' +
    '<div style="text-align:center"><b>' + esc(g ? g.name : '') + '</b>' + (p.body ? '<div style="opacity:.85;font-size:15px;max-width:340px">' + esc(p.body) + '</div>' : '') + '</div></div>';
}
function vApp() {
  const titles = { wall: 'הקיר של סתיו ועדן 💌', album: 'האלבום של כולם 📷', who: 'מי פה? 👀', me: 'הפרופיל שלי ✨' };
  const inner = S.tab === 'wall' ? vWall() : S.tab === 'album' ? vAlbum() : S.tab === 'who' ? vWho() : vMe();
  const nc = unreadChats(), nn = newNotifs();
  let h = '<section class="screen"><div class="apphead"><h2>' + titles[S.tab] + '</h2><div class="headbtns">' +
    '<button class="iconbtn" data-act="openPanel" data-arg="chats" aria-label="צ\'אטים' + (nc ? ', ' + nc + ' חדשים' : '') + '">' + ICON.chat + (nc ? '<span class="count1">' + nc + '</span>' : '') + '</button>' +
    '<button class="iconbtn" data-act="openPanel" data-arg="notifs" aria-label="התראות' + (nn ? ', ' + nn + ' חדשות' : '') + '">' + ICON.bell + (nn ? '<span class="count1">' + nn + '</span>' : '') + '</button></div></div><div class="appbody" data-keep="tab-' + S.tab + '">' + inner + '</div>';
  if (S.tab === 'wall' && visiblePosts().length && !S.composer) h += '<button class="fab" data-act="openComposer" aria-label="העלאת ברכה, תמונה או הקלטה">' + ICON.plus + 'ברכה / תמונה</button>';
  h += '<nav class="tabs">' + [['wall', 'קיר'], ['album', 'אלבום'], ['who', 'מי פה?'], ['me', 'אני']].map((t) => '<button class="' + (S.tab === t[0] ? 'on' : '') + '" data-act="tab" data-arg="' + t[0] + '" aria-current="' + (S.tab === t[0] ? 'page' : 'false') + '">' + ICON[t[0]] + '<span>' + t[1] + '</span></button>').join('') + '</nav>';
  if (S.composer) h += vComposer();
  h += vGuestSheet() + vPanel() + vMatch() + vChat() + vLightbox();
  return h + '</section>';
}

/* ---------- render ---------- */
const app = document.getElementById('app');
let rq = 0;
function scheduleRender() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; render(); }); }
function render() {
  const a = document.activeElement, fid = a && a.id && app.contains(a) ? a.id : null;
  let ss = null, se = null; try { if (fid) { ss = a.selectionStart; se = a.selectionEnd; } } catch (e) {}
  const keep = {}; app.querySelectorAll('[data-keep]').forEach((el) => { keep[el.dataset.keep] = { top: el.scrollTop, atEnd: el.scrollTop + el.clientHeight >= el.scrollHeight - 30 }; });
  let html;
  if (S.screen === 'splash') html = vSplash();
  else if (S.screen === 'setupError') html = vSetupError();
  else if (S.screen === 'welcome') html = vWelcome();
  else if (S.screen === 'login') html = vLogin();
  else if (S.screen === 'app') html = vApp();
  else html = vSignup();
  if (S.screen === 'app') html += vA2hs() + vPushAsk();
  app.innerHTML = gx(html, S.gender) + (S.toast ? '<div class="toast" role="status">' + esc(S.toast) + '</div>' : '');
  app.querySelectorAll('[data-keep]').forEach((el) => {
    const k = keep[el.dataset.keep];
    if (el.dataset.keep === 'msgs') { if (!k || k.atEnd) el.scrollTop = el.scrollHeight; else el.scrollTop = k.top; }
    else if (k) el.scrollTop = k.top;
  });
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus({ preventScroll: true }); try { if (ss != null) el.setSelectionRange(ss, se); } catch (e) {} } }
  if (S.playing && player) setProg(S.playing, player.duration ? player.currentTime / player.duration : 0);
  if (S.chatWith && unread(S.chatWith)) { markRead(S.chatWith); }
}
let K = 1;
function set(o) { Object.assign(S, o); render(); }
function errText(e) {
  const m = String((e && (e.message || e.error_description || e.msg)) || '');
  if (/anonymous sign-ins are disabled/i.test(m)) return 'ההרשמה עוד סגורה: צריך להדליק Anonymous sign-ins ב-Supabase.';
  if (/could not find the function|schema cache|does not exist/i.test(m)) return 'מסד הנתונים עוד לא מוכן: צריך להריץ את schema.sql ב-Supabase.';
  if (/failed to fetch|network/i.test(m)) return 'אין חיבור לאינטרנט. נסו שוב עוד רגע.';
  return ERR + (m ? ' (' + m.slice(0, 120) + ')' : '');
}
let toastT = 0;
function toast(t) { S.toast = t; render(); clearTimeout(toastT); toastT = setTimeout(() => { S.toast = ''; render(); }, 7000); }
function enterApp() { set({ screen: 'app', tab: 'wall', joined: true, editing: false, busy: false }); }

function confetti() {
  const fx = document.getElementById('fx');
  const colors = ['#E0569B', '#1E1B18', '#F5C928', '#7CCFEF'];
  let out = '';
  for (let i = 0; i < 56; i++) {
    const w = 6 + (i * 7) % 7, hh = i % 3 === 0 ? w : w * 1.8;
    out += '<span class="confetti" style="left:' + ((i * 37 + 11) % 100) + '%;width:' + w + 'px;height:' + hh + 'px;background:' + colors[i % 4] + ';border-radius:' + (i % 4 === 0 ? '50%' : '2px') + ';--dx:' + (((i * 29) % 120) - 60) + 'px;--rot:' + (360 + (i * 47) % 540) + 'deg;--dur:' + (1.6 + ((i * 13) % 10) / 10) + 's;--delay:' + ((i * 17) % 40) / 100 + 's"></span>';
  }
  fx.innerHTML = out;
  setTimeout(() => { fx.innerHTML = ''; }, 3200);
}

/* ---------- photos ---------- */
function resizeImage(file, max) {
  return new Promise((res, rej) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      let w = img.naturalWidth, h = img.naturalHeight; const k = Math.min(1, max / Math.max(w, h));
      w = Math.round(w * k); h = Math.round(h * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(u);
      c.toBlob((b) => b ? res(b) : rej(new Error('resize')), 'image/jpeg', 0.84);
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('image')); };
    img.src = u;
  });
}
const pickPhoto = document.getElementById('pickPhoto');
const pickSelfie = document.getElementById('pickSelfie');
pickPhoto.addEventListener('change', async () => {
  const f = pickPhoto.files && pickPhoto.files[0]; pickPhoto.value = '';
  if (!f) return;
  try { const b = await resizeImage(f, 1600); if (S.draftPhoto) URL.revokeObjectURL(S.draftPhoto.url); set({ draftPhoto: { blob: b, url: URL.createObjectURL(b) }, composer: true }); }
  catch (e) { toast('את התמונה הזו לא הצלחנו לפתוח. נסו אחרת.'); }
});
pickSelfie.addEventListener('change', async () => {
  const f = pickSelfie.files && pickSelfie.files[0]; pickSelfie.value = '';
  if (!f) return;
  set({ selfieBusy: true });
  try {
    const b = await resizeImage(f, 700);
    await DB.ensureSession();
    const ref = await DB.upload(b, 'media', 'jpg');
    if (S.selfieUrl && S.selfieUrl.indexOf('blob:') === 0 && S.selfieUrl !== ref) URL.revokeObjectURL(S.selfieUrl);
    if (D.meId && S.screen === 'app') { await DB.updateMe({ photo_url: ref }); set({ selfieBusy: false }); }
    else set({ selfieBusy: false, selfieRef: ref, selfieUrl: URL.createObjectURL(b) });
  } catch (e) { S.selfieBusy = false; toast('הסלפי לא עלה. ' + errText(e)); }
});

/* ---------- voice ---------- */
let rec = null, recTimer = 0;
async function startRec() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) return toast('הדפדפן הזה לא יודע להקליט. נסו בכרום או בספארי.');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { return toast('צריך לאשר גישה למיקרופון כדי להקליט.'); }
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  let mr;
  try { mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined); } catch (e) { stream.getTracks().forEach((t) => t.stop()); return toast('ההקלטה לא הצליחה להתחיל.'); }
  const chunks = [];
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  mr.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    clearInterval(recTimer);
    const secs = Math.max(1, Math.round((Date.now() - rec.start) / 1000));
    const blob = new Blob(chunks, { type: (mr.mimeType || type || 'audio/webm').split(';')[0] });
    rec = null;
    if (S.draftAudio) URL.revokeObjectURL(S.draftAudio.url);
    set({ recording: false, draftAudio: blob.size ? { blob, url: URL.createObjectURL(blob), secs } : null });
  };
  if (S.draftAudio) { URL.revokeObjectURL(S.draftAudio.url); S.draftAudio = null; }
  mr.start(250);
  rec = { mr, start: Date.now() };
  set({ recording: true });
  recTimer = setInterval(() => {
    const s = (Date.now() - rec.start) / 1000;
    const el = document.getElementById('rect'); if (el) el.textContent = fmtSecs(s) + ' / 1:00';
    if (s >= 60) stopRec();
  }, 250);
}
function stopRec() { if (rec && rec.mr.state !== 'inactive') rec.mr.stop(); }

let player = null;
function setProg(key, f) { const el = app.querySelector('[data-prog="' + (window.CSS && CSS.escape ? CSS.escape(key) : key) + '"]'); if (el) el.style.width = Math.round(f * 100) + '%'; }
function play(el, key) {
  if (S.playing === key && player) { player.pause(); player = null; return set({ playing: null }); }
  if (player) player.pause();
  player = new Audio(el.dataset.src);
  player.addEventListener('timeupdate', () => setProg(key, player && player.duration ? player.currentTime / player.duration : 0));
  player.addEventListener('ended', () => { player = null; set({ playing: null }); });
  player.play().catch(() => { player = null; set({ playing: null }); toast('לא הצלחנו להשמיע את ההקלטה.'); });
  set({ playing: key });
}

/* ---------- actions ---------- */
function clearDraft() {
  if (rec) stopRec();
  if (S.draftPhoto) URL.revokeObjectURL(S.draftPhoto.url);
  Object.assign(S, { draft: '', draftPhoto: null, draftAudio: null, draftPriv: false, recording: false });
}
async function submitStep() {
  if (!canNext()) return;
  S.busy = true; S.regErr = ''; render();
  try {
    const fields = { name: nm(), gender: S.gender || null, insta: igHandle(S.insta) || null, status: S.status, fact: S.fact.trim() || null };
    if (S.selfieRef) fields.photo_url = S.selfieRef;
    if (!D.meId) await DB.register();
    await DB.updateMe(fields);
    S.selfieRef = null; S.selfieUrl = null; S.busy = false;
    if (S.editing) return set({ screen: 'app', tab: 'me', editing: false });
    enterApp();
    if (!isStandalone()) set({ a2hs: true }); else if (pushState() === 'off') set({ pushAsk: true });
  } catch (e) {
    S.busy = false;
    if (/phone_taken/.test((e && e.message) || '')) return set({ regErr: 'taken' });
    toast(errText(e));
  }
}
async function doLogin(phone) {
  S.busy = true; S.loginErr = ''; render();
  try { const ok = await DB.claim(phone); S.busy = false; if (ok) enterApp(); else set({ screen: 'login', loginPhone: phone, loginErr: 'notfound' }); }
  catch (e) { S.busy = false; toast(errText(e)); }
}

const ACT = {
  reload() { location.reload(); },
  start(el) { if (S.busy) return; prefillFromRsvp(); S.busy = true; el.classList.add('popping'); confetti(); setTimeout(() => { S.busy = false; set({ screen: D.meId ? 'app' : 'signup' }); }, 1300); },
  toLogin() { set({ screen: 'login', loginErr: '' }); },
  go(_, arg) { set({ screen: arg, loginErr: '' }); },
  login() { const d = digits(S.loginPhone); if (d.length >= 9 && !S.busy) doLogin(d); },
  loginWithPhone() { doLogin(digits(S.phone)); },
  registerFromLogin() { set({ screen: 'signup', phone: S.loginPhone, loginErr: '' }); },
  back() { if (S.editing) return set({ screen: 'app', tab: 'me', editing: false, selfieRef: null, selfieUrl: null }); set({ screen: 'welcome' }); },
  next() { submitStep(); },
  gender(_, a) { set({ gender: a }); },
  status(_, a) { set({ status: a }); },
  pickSelfie() { if (!S.selfieBusy) pickSelfie.click(); },
  newPhoto() { pickPhoto.click(); },
  dismissJoined() { set({ joined: false }); },
  openComposer() { set({ composer: true }); },
  closeComposer() { clearDraft(); set({ composer: false }); },
  rmPhoto() { if (S.draftPhoto) URL.revokeObjectURL(S.draftPhoto.url); set({ draftPhoto: null }); },
  rmAudio() { if (S.playing === 'draft' && player) { player.pause(); player = null; S.playing = null; } if (S.draftAudio) URL.revokeObjectURL(S.draftAudio.url); set({ draftAudio: null }); },
  startRec() { startRec(); },
  stopRec() { stopRec(); },
  togglePriv() { set({ draftPriv: !S.draftPriv }); },
  starter(_, a) { const st = STARTERS[+a]; set({ composer: true, draft: st.text }); if (st.rec) startRec(); },
  async publish() {
    const body = S.draft.trim();
    if (S.sending || S.recording || !(body || S.draftPhoto || S.draftAudio)) return;
    const priv = S.draftPriv;
    set({ sending: true });
    try {
      await DB.createPost({ body, photo: S.draftPhoto && S.draftPhoto.blob, audio: S.draftAudio && S.draftAudio.blob, secs: S.draftAudio && S.draftAudio.secs, priv });
      clearDraft();
      S.sending = false; S.composer = false; S.joined = false; S.tab = 'wall';
      toast(priv ? 'נשלח רק לסתיו ועדן 💌' : 'עלה לקיר! 🎉');
    } catch (e) { S.sending = false; toast('הברכה לא נשלחה. בדקו את הקליטה ונסו שוב.'); }
  },
  async delPost(_, id) {
    if (!window.confirm('למחוק את הברכה?')) return;
    try { await DB.deletePost(id); render(); } catch (e) { toast(ERR); }
  },
  async react(_, a) { const [id, k] = a.split(':'); const pr = DB.toggleReaction(id, k); render(); try { await pr; } catch (e) { render(); } },
  play(el, key) { play(el, key); },
  lightbox(_, id) { set({ lightbox: id }); },
  closeLightbox() { set({ lightbox: null }); },
  tab(_, a) { set({ tab: a }); },
  whoFilter(_, a) { set({ whoFilter: a }); },
  shuffle() { set({ spot: S.spot + 1 }); },
  openGuest(_, a) { set({ guest: a }); },
  closeGuest() { set({ guest: null }); },
  async nudge(_, a) { const p = DB.nudge(a); render(); try { await p; } catch (e) { render(); toast(ERR); } },
  closeMatch() { set({ matchWith: null, guest: null }); },
  startChat(_, a) { markRead(a); set({ chatWith: a, matchWith: null, guest: null, panel: null }); },
  closeChat() { set({ chatWith: null }); },
  async sendChat() {
    const t = S.chatDraft.trim(); if (!t) return;
    S.chatDraft = ''; render();
    try { await DB.send(S.chatWith, t); render(); } catch (e) { S.chatDraft = t; toast('ההודעה לא נשלחה.'); }
  },
  edit() { fillFromMe(); set({ screen: 'signup', editing: true }); },
  closeA2hs() { set({ a2hs: false }); },
  showA2hs() { set({ a2hs: true }); },
  enablePush() { enablePush(); },
  closePushAsk() { store.set('askedPush', 1); set({ pushAsk: false }); },
  dismissAnn(_, id) { store.set('annDismissed', id); render(); },
  async install() { if (!installEvt) return; installEvt.prompt(); try { await installEvt.userChoice; } catch (e) {} installEvt = null; set({ a2hs: false }); },
  openPanel(_, a) { if (a === 'notifs') { S.panelSeen = store.get('notifSeen', ''); const l = notifs(); if (l.length) store.set('notifSeen', String(l[0].t || '')); } set({ panel: a }); },
  closePanel() { set({ panel: null }); },
  goWho() { set({ panel: null, tab: 'who' }); },
  openNotif(_, a) { const [k, id] = a.split(':'); if (k === 'nudge') { markRead(id); set({ panel: null, chatWith: id }); } else set({ panel: null, tab: 'wall' }); }
};

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !app.contains(el)) {
    const sc = e.target.classList && e.target.classList.contains('scrim') ? e.target.dataset.close : null;
    if (sc === 'composer' && !S.sending) ACT.closeComposer(); else if (sc === 'guest') ACT.closeGuest(); else if (sc === 'a2hs') ACT.closeA2hs(); else if (sc === 'push') ACT.closePushAsk();
    return;
  }
  if (el.getAttribute('aria-disabled') === 'true') return;
  const fn = ACT[el.dataset.act]; if (fn) fn(el, el.dataset.arg);
});
app.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.field; if (!k) return;
  S[k] = e.target.value;
  if (k === 'loginPhone') S.loginErr = '';
  if (k === 'phone') S.regErr = '';
  render();
});
app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'chatq') { e.preventDefault(); ACT.sendChat(); } });

/* drag the floating emojis */
let drag = null;
app.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-drag]'); if (!el) return;
  e.preventDefault();
  const i = +el.dataset.drag, cur = S.offsets[i] || { x: 0, y: 0 };
  drag = { el, i, sx: e.clientX, sy: e.clientY, ox: cur.x, oy: cur.y };
  try { el.setPointerCapture(e.pointerId); } catch (err) {}
  el.classList.add('dragging');
});
app.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const o = ORBIT[drag.i], off = { x: drag.ox + (e.clientX - drag.sx) / K, y: drag.oy + (e.clientY - drag.sy) / K };
  S.offsets[drag.i] = off;
  drag.el.style.transform = pos(o.r, o.a, off).replace('transform:', '');
});
const endDrag = () => { if (drag) { drag.el.classList.remove('dragging'); drag = null; } };
app.addEventListener('pointerup', endDrag);
app.addEventListener('pointercancel', endDrag);
setInterval(() => { if (S.screen === 'app' && S.tab === 'wall' && !S.composer && !document.hidden) scheduleRender(); }, 60000);

/* ---------- start ---------- */
if (CONFIGURED && !REMOTE) { S.screen = 'setupError'; render(); return; }
const swReady = ('serviceWorker' in navigator) ? navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).catch(() => null) : null;
setInterval(() => { if (S.screen === 'app' && D.schedule.length && !document.hidden) scheduleRender(); }, 60000);
render();
const bootTimeout = setTimeout(() => { if (S.screen === 'splash') set({ screen: 'welcome' }); }, 7000);
DB.boot().then(async () => {
  clearTimeout(bootTimeout);
  if (D.meId) {
    fillFromMe();
    const m = me();
    if (TABLE && m && m.table_no !== TABLE) { try { await DB.updateMe({ table_no: TABLE }); } catch (e) {} }
    const unseen = D.nudges.filter((n) => n.to_id === D.meId && !store.get('seenNudges', {})[n.from_id]);
    if (unseen.length) onNudgeIn(unseen[unseen.length - 1].from_id);
    set({ screen: 'app', tab: 'wall' });
    if (swReady) { try { const reg = await swReady; const sub = reg && reg.pushManager && await reg.pushManager.getSubscription(); if (sub) { S.pushOn = true; savePush(sub).catch(() => {}); } } catch (e) {} }
    if (pushState() === 'off' && !store.get('askedPush', 0)) set({ pushAsk: true });
  } else if (S.screen === 'splash') set({ screen: 'welcome' });
}).catch(() => { clearTimeout(bootTimeout); if (S.screen === 'splash') set({ screen: 'welcome' }); });
})();
