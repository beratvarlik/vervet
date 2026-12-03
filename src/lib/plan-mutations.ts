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
