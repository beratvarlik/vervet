// Vervet bildirim fonksiyonu. pg_cron her dakika çağırır (supabase/sql/schedule_notify.sql).
//
// Dört tür bildirim:
//   digest   — ayarlardaki saatlerde bugünün/yarının plan özeti
//   reminder — plan saatinden (kategori varsayılanı kadar) önce tekil hatırlatma
//   payment  — ödeme planı için "N gün önce" hatırlatması (her gün 09:00'dan sonra bir kez)
//   shopping — ayarlardaki saatlerde, eksik listesi boş değilse "unutma" hatırlatması
// Tekilleştirme: notification_log.dedupe_key unique; önce log'a yazılır, yazılabildiyse gönderilir
// (en fazla bir kez). Sessiz saatlerde gönderilmez; plan henüz geçmediyse sessiz saat bitince gider.
//
// Gerekli ortam değişkenleri (supabase secrets set ...):
//   CRON_SECRET        pg_cron'un x-cron-secret başlığında gönderdiği paylaşılan sır
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:... ya da https://...)
// SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY otomatik verilir.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3'

const TIME_ZONE = 'Europe/Istanbul'
const PAYMENT_NOTIFY_FROM_MIN = 9 * 60
/** Dakikalık cron bir iki tur kaçırırsa özetin hâlâ gönderilebileceği pencere. */
const DIGEST_GRACE_MIN = 10

type Kind = 'digest' | 'reminder' | 'payment' | 'shopping'

type Category = 'ders' | 'duzenli_odeme' | 'duzenli_kazanc' | 'odeme' | 'onemli' | 'ertelenebilir'

type Plan = {
  id: string
  owner_id: string
  title: string
  category: Category
  date: string
  start_time: string | null
  amount: number | null
  status: string
}

type Settings = {
  owner_id: string
  digest_times: { time?: string; scope?: string }[]
  shopping_times: unknown
  remind_defaults: Record<string, number>
  payment_remind_days_before: number
  quiet_start: string
  quiet_end: string
}

type Message = { title: string; body: string; url: string; tag: string }

const DEFAULT_REMIND: Record<Category, number | null> = {
  ders: 30,
  duzenli_odeme: 60,
  duzenli_kazanc: 60,
  odeme: 60,
  onemli: 60,
  ertelenebilir: 15,
}

const encoder = new TextEncoder()

async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ])
  const va = new Uint8Array(ha)
  const vb = new Uint8Array(hb)
  let diff = 0
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i]
  return diff === 0
}

// ---- Tarih/saat (Europe/Istanbul) ----

function istanbulNow(): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)!.value
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  }
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':')
  return Number(h) * 60 + Number(m)
}

function hhmm(time: string): string {
  return time.slice(0, 5)
}

function inQuietHours(nowMin: number, start: string, end: string): boolean {
  const s = toMinutes(start)
  const e = toMinutes(end)
  if (s === e) return false
  return s < e ? nowMin >= s && nowMin < e : nowMin >= s || nowMin < e
}

const dayFormat = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  weekday: 'long',
})
function dayLabel(iso: string): string {
  return dayFormat.format(new Date(`${iso}T00:00:00Z`))
}

const tryFormat = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 2,
})

// ---- Mesajlar ----

function digestMessage(scope: 'today' | 'tomorrow', date: string, plans: Plan[]): Message | null {
  const pending = plans
    .filter((p) => p.status === 'pending')
    .sort((a, b) => (a.start_time ?? '99').localeCompare(b.start_time ?? '99'))
  if (pending.length === 0) return null
  const head = scope === 'today' ? 'Bugün' : 'Yarın'
  const lines = pending.slice(0, 5).map((p) => (p.start_time ? `${hhmm(p.start_time)} ` : '') + p.title)
  if (pending.length > 5) lines.push(`+${pending.length - 5} plan daha`)
  return {
    title: `${head}: ${pending.length} plan`,
    body: lines.join('\n'),
    url: scope === 'today' ? '/' : `/?gun=${date}`,
    tag: `digest-${scope}`,
  }
}

function reviewMessage(plans: Plan[]): Message | null {
  const pending = plans
    .filter((p) => p.status === 'pending')
    .sort((a, b) => (a.start_time ?? '99').localeCompare(b.start_time ?? '99'))
  if (pending.length === 0) return null
  const lines = pending.slice(0, 4).map((p) => p.title)
  if (pending.length > 4) lines.push(`+${pending.length - 4} plan daha`)
  return {
    title: 'Bugün ne yaptın?',
    body: `${pending.length} plan işaretlenmeyi bekliyor\n${lines.join(', ')}`,
    url: '/gun-sonu',
    tag: 'review',
  }
}

function reminderMessage(plan: Plan, minutesLeft: number): Message {
  const when = minutesLeft <= 1 ? 'şimdi' : `${minutesLeft} dk sonra`
  return {
    title: plan.title,
    body: `${hhmm(plan.start_time!)} · ${when}`,
    url: `/plan/${plan.id}`,
    tag: `reminder-${plan.id}`,
  }
}

function paymentMessage(plan: Plan, daysBefore: number): Message {
  const when = daysBefore === 0 ? 'Bugün' : daysBefore === 1 ? 'Yarın' : dayLabel(plan.date)
  const amount = plan.amount !== null ? ` · ${tryFormat.format(plan.amount)}` : ''
  return {
    title: `${plan.category === 'duzenli_kazanc' ? 'Kazanç' : 'Ödeme'}: ${plan.title}`,
    body: `${when}${amount}`,
    url: `/plan/${plan.id}`,
    tag: `payment-${plan.id}`,
  }
}

function shoppingMessage(titles: string[]): Message {
  const names = titles.slice(0, 8)
  if (titles.length > 8) names.push(`+${titles.length - 8} eksik daha`)
  return {
    title: `Unutma: evde ${titles.length} eksik var`,
    body: names.join(', '),
    url: '/eksikler',
    tag: 'shopping',
  }
}

// ---- Gönderim ----

/** dedupe_key daha önce yazılmadıysa log'a yazar ve true döner. */
async function claim(
  admin: SupabaseClient,
  ownerId: string,
  kind: Kind,
  key: string,
  planId: string | null,
  message: Message,
): Promise<boolean> {
  const { data, error } = await admin
    .from('notification_log')
    .upsert(
      { owner_id: ownerId, kind, dedupe_key: key, plan_id: planId, payload: message },
      { onConflict: 'dedupe_key', ignoreDuplicates: true },
    )
    .select('id')
  if (error) {
    console.error('notify: log yazılamadı', error.message)
    return false
  }
  return (data?.length ?? 0) > 0
}

async function send(
  admin: SupabaseClient,
  subs: { id: string; endpoint: string; p256dh: string; auth: string }[],
  message: Message,
): Promise<number> {
  let delivered = 0
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(message),
          { TTL: 60 * 60 },
        )
        delivered++
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        // Abonelik artık geçerli değil: temizle.
        if (status === 404 || status === 410) {
          await admin.from('push_subscriptions').delete().eq('id', s.id)
        } else {
          console.error('notify: gönderim hatası', status)
        }
      }
    }),
  )
  return delivered
}

async function processOwner(admin: SupabaseClient, settings: Settings): Promise<number> {
  const now = istanbulNow()
  if (inQuietHours(now.minutes, settings.quiet_start, settings.quiet_end)) return 0

  const { data: subs, error: subsError } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('owner_id', settings.owner_id)
  if (subsError || !subs || subs.length === 0) return 0

  const today = now.date
  const tomorrow = addDays(today, 1)
  const paymentDays = settings.payment_remind_days_before
  const paymentDate = addDays(today, paymentDays)

  const { data: planRows, error: plansError } = await admin
    .from('plans')
    .select('id, owner_id, title, category, date, start_time, amount, status')
    .eq('owner_id', settings.owner_id)
    .eq('status', 'pending')
    .in('date', [...new Set([today, tomorrow, paymentDate])])
  if (plansError) {
    console.error('notify: planlar okunamadı', plansError.message)
    return 0
  }
  const plans = (planRows ?? []) as Plan[]

  const queue: { kind: Kind; key: string; planId: string | null; message: Message }[] = []

  // Özetler
  for (const d of settings.digest_times ?? []) {
    if (typeof d.time !== 'string') continue
    const due = toMinutes(d.time)
    if (now.minutes < due || now.minutes >= due + DIGEST_GRACE_MIN) continue
    const scope = d.scope === 'tomorrow' || d.scope === 'review' ? d.scope : 'today'
    const date = scope === 'tomorrow' ? tomorrow : today
    const dayPlans = plans.filter((p) => p.date === date)
    const message = scope === 'review' ? reviewMessage(dayPlans) : digestMessage(scope, date, dayPlans)
    if (message) queue.push({ kind: 'digest', key: `digest:${today}:${hhmm(d.time)}:${scope}`, planId: null, message })
  }

  // Eksik listesi: saati geldiyse ve listede alınmamış bir şey varsa.
  const shoppingTimes = Array.isArray(settings.shopping_times) ? settings.shopping_times : []
  const shoppingDue = shoppingTimes.filter((t): t is string => {
    if (typeof t !== 'string') return false
    const due = toMinutes(t)
    return now.minutes >= due && now.minutes < due + DIGEST_GRACE_MIN
  })
  if (shoppingDue.length > 0) {
    const { data: items, error: itemsError } = await admin
      .from('shopping_items')
      .select('title')
      .eq('owner_id', settings.owner_id)
      .is('bought_at', null)
      .order('created_at', { ascending: false })
    // Liste okunamazsa plan bildirimleri yine de gitsin.
    if (itemsError) console.error('notify: eksik listesi okunamadı', itemsError.message)
    if (items && items.length > 0) {
      const message = shoppingMessage(items.map((i) => i.title as string))
      for (const t of shoppingDue) {
        queue.push({ kind: 'shopping', key: `shopping:${today}:${hhmm(t)}`, planId: null, message })
      }
    }
  }

  // Tekil hatırlatmalar: yalnızca bugünün saatli planları, başlamadan önce.
  for (const p of plans) {
    if (p.date !== today || !p.start_time) continue
    // Ödeme/kazançlar saatsizdir; onlar için ayrı ödeme hatırlatması gönderilir.
    if (p.category === 'odeme' || p.category === 'duzenli_odeme' || p.category === 'duzenli_kazanc') continue
    const before = settings.remind_defaults?.[p.category] ?? DEFAULT_REMIND[p.category]
    if (typeof before !== 'number') continue
    const start = toMinutes(p.start_time)
    if (now.minutes >= start - before && now.minutes < start) {
      queue.push({
        kind: 'reminder',
        key: `reminder:${p.id}:${p.date}:${hhmm(p.start_time)}`,
        planId: p.id,
        message: reminderMessage(p, start - now.minutes),
      })
    }
  }

  // Ödeme hatırlatmaları
  if (now.minutes >= PAYMENT_NOTIFY_FROM_MIN) {
    for (const p of plans) {
      if (p.date !== paymentDate) continue
      if (p.category !== 'odeme' && p.category !== 'duzenli_odeme' && p.category !== 'duzenli_kazanc') continue
      queue.push({
        kind: 'payment',
        key: `payment:${p.id}:${p.date}`,
        planId: p.id,
        message: paymentMessage(p, paymentDays),
      })
    }
  }

  let sent = 0
  for (const item of queue) {
    if (!(await claim(admin, settings.owner_id, item.kind, item.key, item.planId, item.message))) continue
    if ((await send(admin, subs, item.message)) > 0) sent++
  }
  return sent
}

/** Yalnızca x-cron-secret doğrulandıktan sonra çağrılır; hata nedenini cron günlüğünde görmek için. */
function json500(code: string, message: string): Response {
  return new Response(JSON.stringify({ error: code, message }), {
    status: 500,
    headers: { 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get('CRON_SECRET')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')
  const vapidSubject = Deno.env.get('VAPID_SUBJECT')

  if (!cronSecret || !supabaseUrl || !serviceKey || !vapidPublic || !vapidPrivate || !vapidSubject) {
    console.error('notify: eksik ortam değişkeni')
    return new Response('not found', { status: 404 })
  }

  const provided = req.headers.get('x-cron-secret') ?? ''
  if (req.method !== 'POST' || !(await safeEqual(provided, cronSecret))) {
    return new Response('not found', { status: 404 })
  }

  try {
    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate)
  } catch (e) {
    return json500('vapid_invalid', e instanceof Error ? e.message : String(e))
  }
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data, error } = await admin
    .from('settings')
    .select('owner_id, digest_times, shopping_times, remind_defaults, payment_remind_days_before, quiet_start, quiet_end')
  if (error) {
    console.error('notify: ayarlar okunamadı', error.message)
    return json500('settings_read_failed', error.message)
  }

  let sent = 0
  try {
    for (const s of (data ?? []) as Settings[]) sent += await processOwner(admin, s)
  } catch (e) {
    console.error('notify: beklenmeyen hata', e)
    return json500('unexpected', e instanceof Error ? e.message : String(e))
  }
  return new Response(JSON.stringify({ sent }), { headers: { 'Content-Type': 'application/json' } })
})
