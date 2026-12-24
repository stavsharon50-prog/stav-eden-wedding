# סתיו ועדן מתחתנים

אפליקציית דפדפן ליום החתונה (28.05.27, ערוגות בושם). אורחים סורקים ברקוד בשולחן, נרשמים בדקה, משאירים ברכות (טקסט, תמונה, הקלטה קולית) ומכירים אחד את השני ב"מי פה?".

## הקבצים

| קובץ | מה זה |
|---|---|
| `index.html` | האפליקציה לאורחים |
| `app.js` | כל ההתנהגות של האפליקציה |
| `config.js` | החיבור ל-Supabase (המפתח הציבורי בלבד) |
| `admin.html` | עמוד ניהול לזוג: הסתרת ברכות, ברכות פרטיות, רשימת אורחים |
| `qr.html` | ברקודים להדפסה, אחד לכל שולחן |
| `rsvp.html` | עמוד אישור ההגעה שהמוזמנים פותחים מהלינק האישי |
| `rsvp-admin.html` | ניהול אישורי הגעה: ייבוא מאקסל, שליחה בוואטסאפ/SMS, סימון ידני, הורדה לאקסל |
| `supabase/rsvp.sql` | רשימת המוזמנים והקישור שלה לאפליקציה |
| `supabase/schema.sql` | מסד הנתונים, הרשאות, אחסון קבצים ועדכון חי |
| `supabase/push.sql` | התראות, הודעות מהזוג לכולם, והלו״ז |
| `supabase/functions/notify/index.ts` | שולח את ההתראות לטלפונים |
| `sw.js` | מציג התראות גם כשהאפליקציה סגורה |

## הקמה ב-Supabase (פעם אחת)

1. **SQL Editor** ← New query ← להדביק את כל `supabase/schema.sql` ← Run.
2. **Authentication** ← Sign In / Providers ← להדליק **Allow anonymous sign-ins**.
3. קוד ניהול: שאילתה נפרדת ב-SQL Editor (לא לשמור אותה בקובץ בריפו):
   `update public.settings set value = 'הקוד-שלכם' where key = 'admin_code';`
   לפחות 6 תווים. אחר כך נכנסים ל-`admin.html` עם הקוד.

בלי `config.js` מלא האפליקציה רצה במצב הדגמה, עם אורחים לדוגמה, והנתונים נשמרים רק בטלפון.

## התראות (פעם אחת)

1. **SQL Editor**: להריץ את `supabase/push.sql`.
2. **Edge Functions** ← Deploy a new function ← Via Editor ← שם: `notify` ← להדביק את `supabase/functions/notify/index.ts` ← Deploy. בהגדרות הפונקציה לכבות **Verify JWT**.
3. **Edge Functions ← Secrets**: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `WEBHOOK_SECRET` (המפתח הציבורי נמצא ב-`config.js`, השניים האחרים לא נשמרים בריפו).
4. **SQL Editor**, שאילתה נפרדת: `update public.settings set value = '<WEBHOOK_SECRET>' where key = 'webhook_secret';`

## אישורי הגעה (פעם אחת)

ב-SQL Editor להריץ את `supabase/rsvp.sql`. אחר כך נכנסים ל-`rsvp-admin.html` עם קוד הניהול.
