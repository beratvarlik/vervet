import { useMutation, useQueryClient } from '@tanstack/react-query'

import { formValuesToRow, isRecurringCategory, repeatDates, type PlanFormValues } from '@/lib/plan-form'
import type { Plan } from '@/lib/plans'
import { supabase } from '@/lib/supabase'

/** Düzenli ödeme/kazanç: bir series satırı + dönemdeki her gün için bir plan ekler. */
async function insertRecurring(
  values: PlanFormValues,
  row: ReturnType<typeof formValuesToRow>,
): Promise<Plan> {
  const dates = repeatDates(values.date, values.repeat as 'weekly' | 'monthly' | 'yearly', values.repeatUntil)
  const { data: series, error: seriesError } = await supabase
    .from('series')
    .insert({
      title: row.title,
      category: row.category,
      start_time: row.start_time,
      end_time: row.end_time,
      details: row.details,
      location: row.location,
      url: row.url,
      amount: row.amount,
      frequency: values.repeat === 'weekly' ? 'weekly' : 'monthly',
      interval_n: values.repeat === 'yearly' ? 12 : 1,
      day_of_month: values.repeat === 'weekly' ? null : Number(values.date.slice(8, 10)),
      starts_on: values.date,
      ends_on: values.repeatUntil,
    })
    .select('id')
    .single()
  if (seriesError) throw seriesError

  const { data, error } = await supabase
    .from('plans')
    .insert(dates.map((date) => ({ ...row, date, series_id: series.id })))
    .select()
    .order('date')
  if (error) {
    await supabase.from('series').delete().eq('id', series.id)
    throw error
  }
  return data[0]
}

/** Yeni plan ekler (id yok) ya da mevcut planı günceller (id var). */
export function useSavePlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: PlanFormValues }): Promise<Plan> => {
      const row = formValuesToRow(values)
      if (!id && isRecurringCategory(values.category) && values.repeat !== 'none') {
        return insertRecurring(values, row)
      }
      const query = id
        ? supabase.from('plans').update(row).eq('id', id)
        : supabase.from('plans').insert(row)
      const { data, error } = await query.select().single()
      if (error) throw error
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['plans'] }),
  })
}

/** Yaptım / Geri al. */
export function useSetPlanDone() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, done }: { id: string; done: boolean }): Promise<Plan> => {
      const { data, error } = await supabase
        .from('plans')
        .update(
          done
            ? { status: 'done', done_at: new Date().toISOString() }
            : { status: 'pending', done_at: null },
        )
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['plans'] }),
  })
}

/**
 * Planı başka bir güne erteler. İlk planlanan gün original_date'te saklanır; taşınma sayacı
 * sıfırlanır (artık "dünden kalan" değil, bilerek ertelenmiş bir plan).
 */
export function useSnoozePlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ plan, date }: { plan: Plan; date: string }): Promise<Plan> => {
      const { data, error } = await supabase
        .from('plans')
        .update({
          date,
          original_date: plan.original_date ?? plan.date,
          carry_count: 0,
          snooze_count: plan.snooze_count + 1,
        })
        .eq('id', plan.id)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['plans'] }),
  })
}

/** Planı siler. scope 'following': aynı serideki bu günden sonraki (dahil) tüm planlar. */
export function useDeletePlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ plan, scope }: { plan: Plan; scope: 'one' | 'following' }) => {
      const query = supabase.from('plans').delete()
      const { error } =
        scope === 'following' && plan.series_id
          ? await query.eq('series_id', plan.series_id).gte('date', plan.date)
          : await query.eq('id', plan.id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['plans'] }),
  })
}

export type ReviewAction =
  | { plan: Plan; action: 'done' }
  | { plan: Plan; action: 'snooze'; date: string }

/** Gün sonu: işaretlenen planları toplu olarak Yaptım / ertele olarak kaydeder. */
export function useApplyDayReview() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (items: ReviewAction[]) => {
      const doneIds = items.filter((i) => i.action === 'done').map((i) => i.plan.id)
      if (doneIds.length > 0) {
        const { error } = await supabase
          .from('plans')
          .update({ status: 'done', done_at: new Date().toISOString() })
          .in('id', doneIds)
        if (error) throw error
      }
      const results = await Promise.all(
        items.flatMap((i) =>
          i.action === 'snooze'
            ? [
                supabase
                  .from('plans')
                  .update({
                    date: i.date,
                    original_date: i.plan.original_date ?? i.plan.date,
                    carry_count: 0,
                    snooze_count: i.plan.snooze_count + 1,
                  })
                  .eq('id', i.plan.id),
              ]
            : [],
        ),
      )
      const failed = results.find((r) => r.error)
      if (failed?.error) throw failed.error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['plans'] }),
  })
}
