import { addMonths, addWeeks, addYears, format, parseISO } from 'date-fns'
import { z } from 'zod'

import { CATEGORIES, CATEGORY_ORDER } from '@/lib/categories'
import { isValidISODate, toMinutes } from '@/lib/date'
import type { Plan } from '@/lib/plans'
import type { TablesInsert } from '@/types/db'

const TIME_RE = /^\d{2}:\d{2}$/

/** "1.250,50" / "1250.5" / "1250,5" -> sayı; geçersizse null. */
export function parseAmount(raw: string): number | null {
  const s = raw.trim().replace(/\s/g, '')
  if (!s) return null
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  return Number(normalized)
}

/** Şeması olmayan "example.com" yazılırsa https:// eklenir. */
export function normalizeUrl(raw: string): string {
  const s = raw.trim()
  if (!s) return ''
  return /^https?:\/\//i.test(s) ? s : `https://${s}`
}

function isValidUrl(raw: string): boolean {
  try {
    const u = new URL(normalizeUrl(raw))
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.')
  } catch {
    return false
  }
}

export const MAX_OCCURRENCES = 120

/** Periyot (tekrar) seçilebilen kategoriler. */
export function isRecurringCategory(category: string): boolean {
  return category === 'duzenli_odeme' || category === 'duzenli_kazanc'
}

export type Repeat = 'none' | 'weekly' | 'monthly' | 'yearly'

export const REPEAT_LABELS: Record<Exclude<Repeat, 'none'>, string> = {
  weekly: 'Haftalık',
  monthly: 'Aylık',
  yearly: 'Yıllık',
}

/**
 * İlk günden bitiş gününe (dahil) tekrar günleri. Ay sonu taşmaları o ayın son gününe çekilir
 * (31'i olan plan Şubat'ta 28'ine düşer, Mart'ta yine 31'ine döner).
 */
export function repeatDates(start: string, repeat: Repeat, until: string): string[] {
  if (repeat === 'none') return [start]
  const base = parseISO(start)
  const add = { weekly: addWeeks, monthly: addMonths, yearly: addYears }[repeat]
  const out: string[] = []
  for (let i = 0; i <= MAX_OCCURRENCES; i++) {
    const d = format(add(base, i), 'yyyy-MM-dd')
    if (d > until) break
    out.push(d)
  }
  return out
}

export const planFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Başlık gerekli').max(120, 'En fazla 120 karakter'),
    category: z.enum(CATEGORY_ORDER as [string, ...string[]]),
    date: z.string().refine(isValidISODate, 'Geçerli bir gün seç'),
    startTime: z.string().refine((v) => v === '' || TIME_RE.test(v), 'Geçersiz saat'),
    endTime: z.string().refine((v) => v === '' || TIME_RE.test(v), 'Geçersiz saat'),
    details: z.string().max(2000, 'En fazla 2000 karakter'),
    location: z.string().max(200, 'En fazla 200 karakter'),
    url: z.string().refine((v) => v.trim() === '' || isValidUrl(v), 'Geçerli bir link gir'),
    amount: z.string(),
    repeat: z.enum(['none', 'weekly', 'monthly', 'yearly']),
    repeatUntil: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.endTime && !v.startTime) {
      ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'Önce başlangıç saati gir' })
    } else if (v.endTime && toMinutes(v.endTime) <= toMinutes(v.startTime)) {
      ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'Bitiş, başlangıçtan sonra olmalı' })
    }
    const hasAmount = CATEGORIES[v.category as keyof typeof CATEGORIES]?.hasAmount
    if (hasAmount && v.amount.trim() && parseAmount(v.amount) === null) {
      ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Geçerli bir tutar gir' })
    }
    if (isRecurringCategory(v.category) && v.repeat !== 'none') {
      if (!isValidISODate(v.repeatUntil)) {
        ctx.addIssue({ code: 'custom', path: ['repeatUntil'], message: 'Bitiş gününü seç' })
      } else if (v.repeatUntil < v.date) {
        ctx.addIssue({ code: 'custom', path: ['repeatUntil'], message: 'Bitiş, ilk günden önce olamaz' })
      } else if (repeatDates(v.date, v.repeat, v.repeatUntil).length > MAX_OCCURRENCES) {
        ctx.addIssue({
          code: 'custom',
          path: ['repeatUntil'],
          message: `En fazla ${MAX_OCCURRENCES} tekrar eklenebilir`,
        })
      }
    }
  })

export type PlanFormValues = z.infer<typeof planFormSchema>

export function emptyFormValues(date: string): PlanFormValues {
  return {
    title: '',
    category: 'onemli',
    date,
    startTime: '',
    endTime: '',
    details: '',
    location: '',
    url: '',
    amount: '',
    repeat: 'none',
    repeatUntil: '',
  }
}

export function planToFormValues(plan: Plan): PlanFormValues {
  return {
    title: plan.title,
    category: plan.category,
    date: plan.date,
    startTime: plan.start_time?.slice(0, 5) ?? '',
    endTime: plan.end_time?.slice(0, 5) ?? '',
    details: plan.details ?? '',
    location: plan.location ?? '',
    url: plan.url ?? '',
    amount: plan.amount === null ? '' : String(plan.amount).replace('.', ','),
    repeat: 'none',
    repeatUntil: '',
  }
}

/** Form -> DB satırı (owner_id'yi DB varsayılanı auth.uid() doldurur). */
export function formValuesToRow(
  v: PlanFormValues,
): Omit<TablesInsert<'plans'>, 'owner_id'> {
  const category = v.category as keyof typeof CATEGORIES
  const hasAmount = CATEGORIES[category].hasAmount
  // Ödeme/kazanç planlarında saat olmaz, yalnızca gün.
  const startTime = hasAmount ? null : v.startTime || null
  return {
    title: v.title.trim(),
    category,
    date: v.date,
    start_time: startTime,
    end_time: startTime && v.endTime ? v.endTime : null,
    details: v.details.trim() || null,
    location: v.location.trim() || null,
    url: v.url.trim() ? normalizeUrl(v.url) : null,
    amount: hasAmount ? parseAmount(v.amount) : null,
  }
}
