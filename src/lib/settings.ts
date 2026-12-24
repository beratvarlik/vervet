import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { CATEGORIES, CATEGORY_ORDER, type PlanCategory } from '@/lib/categories'
import { supabase } from '@/lib/supabase'
import type { Json, Tables } from '@/types/db'

export type SettingsRow = Tables<'settings'>

const TIME_RE = /^\d{2}:\d{2}$/
export const MAX_DIGESTS = 4
export const MAX_SHOPPING_TIMES = 4

export const settingsFormSchema = z.object({
  digests: z
    .array(
      z.object({
        time: z.string().regex(TIME_RE, 'Saat gir'),
        scope: z.enum(['today', 'tomorrow', 'review']),
      }),
    )
    .max(MAX_DIGESTS),
  /** Eksik listesinin her gün hatırlatılacağı saatler; boş = kapalı. */
  shoppingTimes: z
    .array(z.object({ time: z.string().regex(TIME_RE, 'Saat gir') }))
    .max(MAX_SHOPPING_TIMES),
  /** Kategori -> dakika (metin; boş = varsayılan hatırlatma yok). */
  remind: z.record(
    z.string(),
    z.string().refine((v) => v === '' || /^\d{1,4}$/.test(v), '0–9999 arası bir sayı gir'),
  ),
  paymentDays: z.string().regex(/^\d{1,2}$/, '0–99 arası bir sayı gir'),
  quietStart: z.string().regex(TIME_RE, 'Saat gir'),
  quietEnd: z.string().regex(TIME_RE, 'Saat gir'),
})

export type SettingsFormValues = z.infer<typeof settingsFormSchema>

function parseScope(scope: unknown): 'today' | 'tomorrow' | 'review' {
  return scope === 'tomorrow' || scope === 'review' ? scope : 'today'
}

/** settings.shopping_times (jsonb) -> ['18:00', ...] */
export function parseShoppingTimes(value: Json): string[] {
  return Array.isArray(value)
    ? value.filter((t): t is string => typeof t === 'string').map((t) => t.slice(0, 5))
    : []
}

export function settingsToForm(row: SettingsRow): SettingsFormValues {
  const digests = Array.isArray(row.digest_times)
    ? (row.digest_times as { time?: unknown; scope?: unknown }[])
        .filter((d) => typeof d.time === 'string')
        .map((d) => ({
          time: (d.time as string).slice(0, 5),
          scope: parseScope(d.scope),
        }))
    : []
  const defaults = (row.remind_defaults ?? {}) as Record<string, unknown>
  const remind: Record<string, string> = {}
  for (const c of CATEGORY_ORDER) {
    const v = defaults[c]
    remind[c] = typeof v === 'number' ? String(v) : ''
  }
  return {
    digests,
    shoppingTimes: parseShoppingTimes(row.shopping_times).map((time) => ({ time })),
    remind,
    paymentDays: String(row.payment_remind_days_before),
    quietStart: row.quiet_start.slice(0, 5),
    quietEnd: row.quiet_end.slice(0, 5),
  }
}

export function formToSettingsUpdate(v: SettingsFormValues) {
  const remind: Record<string, number> = {}
  for (const c of CATEGORY_ORDER) {
    const raw = v.remind[c] ?? ''
    if (raw !== '') remind[c] = Number(raw)
  }
  // Aynı saat + kapsam iki kez girilmişse teke indir, saate göre sırala.
  const seen = new Set<string>()
  const digests = v.digests
    .filter((d) => {
      const key = `${d.time}/${d.scope}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => a.time.localeCompare(b.time))
  return {
    digest_times: digests as unknown as Json,
    shopping_times: [...new Set(v.shoppingTimes.map((t) => t.time))].sort(),
    remind_defaults: remind as Json,
    payment_remind_days_before: Number(v.paymentDays),
    quiet_start: v.quietStart,
    quiet_end: v.quietEnd,
  }
}

/** Kategorinin varsayılan hatırlatma süresi için yer tutucu (categories.ts'teki değer). */
export function defaultRemindPlaceholder(c: PlanCategory): string {
  const m = CATEGORIES[c].defaultRemindBeforeMin
  return m === null ? 'Yok' : String(m)
}

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async (): Promise<SettingsRow | null> => {
      const { data, error } = await supabase.from('settings').select('*').maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useSaveSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: SettingsFormValues }) => {
      const { data, error } = await supabase
        .from('settings')
        .update(formToSettingsUpdate(values))
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: (data) => queryClient.setQueryData(['settings'], data),
  })
}
