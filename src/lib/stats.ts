import { useQuery } from '@tanstack/react-query'
import { endOfMonth, parseISO } from 'date-fns'

import { CATEGORY_ORDER, type PlanCategory } from '@/lib/categories'
import { addDaysISO, toISODate } from '@/lib/date'
import type { Plan } from '@/lib/plans'
import { supabase } from '@/lib/supabase'

export type Outcome = 'done' | 'snoozedDone' | 'open' | 'missed'

export type Counts = Record<Outcome, number> & { total: number }

export type Stats = {
  overall: Counts
  byCategory: { category: PlanCategory; counts: Counts }[]
}

/** Planın ilk planlandığı gün: taşınan/ertelenen planlar özgün gününde sayılır. */
export function plannedDay(plan: Pick<Plan, 'date' | 'original_date'>): string {
  return plan.original_date ?? plan.date
}

/**
 * Sonuç: yapıldı (ertelenmeden / ertelenerek), açık (henüz zamanı gelmemiş ya da taşınıp
 * bekleyen) veya yapılmadı (atlandı, ya da günü geçmiş ve hâlâ bekliyor — örn. Ders).
 */
export function outcomeOf(plan: Plan, today: string): Outcome {
  if (plan.status === 'done') return plan.snooze_count > 0 ? 'snoozedDone' : 'done'
  if (plan.status === 'skipped') return 'missed'
  return plan.date < today ? 'missed' : 'open'
}

function emptyCounts(): Counts {
  return { total: 0, done: 0, snoozedDone: 0, open: 0, missed: 0 }
}

export function computeStats(plans: Plan[], today: string): Stats {
  const overall = emptyCounts()
  const per = new Map<PlanCategory, Counts>()
  for (const plan of plans) {
    const o = outcomeOf(plan, today)
    const c = per.get(plan.category) ?? emptyCounts()
    for (const target of [overall, c]) {
      target.total += 1
      target[o] += 1
    }
    per.set(plan.category, c)
  }
  return {
    overall,
    byCategory: CATEGORY_ORDER.filter((c) => per.has(c)).map((category) => ({
      category,
      counts: per.get(category)!,
    })),
  }
}

export function percent(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 100)
}

export function monthRange(monthISO: string): { from: string; to: string } {
  return { from: `${monthISO}-01`, to: toISODate(endOfMonth(parseISO(`${monthISO}-01`))) }
}

export function weekRange(mondayISO: string): { from: string; to: string } {
  return { from: mondayISO, to: addDaysISO(mondayISO, 6) }
}

/** [from, to] aralığında planlanmış planlar (ertelenenler/taşınanlar ilk gününde). */
export function usePlanStats(from: string, to: string, today: string) {
  return useQuery({
    queryKey: ['plans', 'stats', from, to, today],
    queryFn: async (): Promise<Stats> => {
      const { data, error } = await supabase
        .from('plans')
        .select('*')
        .or(
          `and(original_date.gte.${from},original_date.lte.${to}),` +
            `and(original_date.is.null,date.gte.${from},date.lte.${to})`,
        )
      if (error) throw error
      return computeStats(data, today)
    },
  })
}
