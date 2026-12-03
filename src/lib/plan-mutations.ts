import { useMutation, useQueryClient } from '@tanstack/react-query'

import { formValuesToRow, type PlanFormValues } from '@/lib/plan-form'
import type { Plan } from '@/lib/plans'
import { supabase } from '@/lib/supabase'

/** Yeni plan ekler (id yok) ya da mevcut planı günceller (id var). */
export function useSavePlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: PlanFormValues }): Promise<Plan> => {
      const row = formValuesToRow(values)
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
