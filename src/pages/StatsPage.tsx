import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { ErrorState } from '@/components/QueryStates'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { CATEGORIES } from '@/lib/categories'
import {
  addDaysISO,
  addMonthsISO,
  formatMonthYear,
  formatWeekRange,
  mondayOf,
  monthOf,
} from '@/lib/date'
import { monthRange, percent, usePlanStats, weekRange, type Counts } from '@/lib/stats'
import { useNow } from '@/lib/use-now'
import { cn } from '@/lib/utils'

type Period = 'week' | 'month'

const SEGMENTS = [
  { key: 'done', label: 'Zamanında yapıldı', color: 'bg-emerald-500' },
  { key: 'snoozedDone', label: 'Erteleyerek yapıldı', color: 'bg-sky-500' },
  { key: 'open', label: 'Bekliyor', color: 'bg-amber-400' },
  { key: 'missed', label: 'Yapılmadı', color: 'bg-rose-500' },
] as const

export function StatsPage() {
  const { today } = useNow()
  const [period, setPeriod] = useState<Period>('month')
  const [weekStart, setWeekStart] = useState(() => mondayOf(today))
  const [month, setMonth] = useState(() => monthOf(today))

  const { from, to } = period === 'week' ? weekRange(weekStart) : monthRange(month)
  const label = period === 'week' ? formatWeekRange(weekStart) : formatMonthYear(month)
  const isCurrent = period === 'week' ? weekStart === mondayOf(today) : month === monthOf(today)

  function shift(dir: 1 | -1) {
    if (period === 'week') setWeekStart(addDaysISO(weekStart, 7 * dir))
    else setMonth(addMonthsISO(month, dir))
  }

  const { data, isPending, isError, refetch } = usePlanStats(from, to, today)

  return (
    <div className="flex flex-col gap-4 p-4 pb-8">
      <div role="group" aria-label="Dönem" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(['week', 'month'] as const).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={period === p}
            onClick={() => setPeriod(p)}
            className={cn(
              'min-h-11 rounded-lg text-sm font-medium transition-colors',
              period === p ? 'bg-background shadow-sm' : 'text-muted-foreground',
            )}
          >
            {p === 'week' ? 'Haftalık' : 'Aylık'}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <Button type="button" variant="ghost" className="size-11" aria-label="Önceki" onClick={() => shift(-1)}>
          <ChevronLeft className="size-5" aria-hidden />
        </Button>
        <p className={cn('text-base font-semibold', isCurrent && 'text-primary')}>{label}</p>
        <Button type="button" variant="ghost" className="size-11" aria-label="Sonraki" onClick={() => shift(1)}>
          <ChevronRight className="size-5" aria-hidden />
        </Button>
      </div>

      {isPending ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : data.overall.total === 0 ? (
        <p className="py-10 text-center text-muted-foreground">Bu dönemde plan yok.</p>
      ) : (
        <>
          <Overview counts={data.overall} />
          <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">Kategorilere göre</h2>
            {data.byCategory.map(({ category, counts }) => {
              const meta = CATEGORIES[category]
              const Icon = meta.icon
              return (
                <div key={category} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Icon className="size-4" style={{ color: meta.color }} aria-hidden />
                      {meta.label}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {counts.total} plan · %{percent(counts.done + counts.snoozedDone, counts.total)} yapıldı
                    </span>
                  </div>
                  <Bar counts={counts} />
                </div>
              )
            })}
          </section>
        </>
      )}
    </div>
  )
}

function Bar({ counts }: { counts: Counts }) {
  return (
    <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden>
      {SEGMENTS.map((s) => (
        <div key={s.key} className={s.color} style={{ width: `${percent(counts[s.key], counts.total)}%` }} />
      ))}
    </div>
  )
}

function Overview({ counts }: { counts: Counts }) {
  const completed = counts.done + counts.snoozedDone
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-sm text-muted-foreground">Toplam plan</p>
          <p className="text-3xl font-semibold tabular-nums">{counts.total}</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-muted-foreground">Gerçekleşen</p>
          <p className="text-3xl font-semibold tabular-nums">%{percent(completed, counts.total)}</p>
        </div>
      </div>
      <Bar counts={counts} />
      <ul className="flex flex-col gap-2">
        {SEGMENTS.map((s) => (
          <li key={s.key} className="flex items-center justify-between text-sm">
            <span className="inline-flex items-center gap-2">
              <span className={cn('size-3 rounded-full', s.color)} aria-hidden />
              {s.label}
            </span>
            <span className="tabular-nums">
              {counts[s.key]} · %{percent(counts[s.key], counts.total)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
