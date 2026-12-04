import { Check, CheckCheck } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { CardListSkeleton, EmptyState, ErrorState } from '@/components/QueryStates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { CATEGORIES } from '@/lib/categories'
import { addDaysISO, formatDayLongISO, isValidISODate, todayISO } from '@/lib/date'
import { useApplyDayReview, type ReviewAction } from '@/lib/plan-mutations'
import { comparePlans, formatAmount, timeLabel, usePlans, type Plan } from '@/lib/plans'
import { cn } from '@/lib/utils'

type Choice = 'done' | 'keep' | 'snooze'
type State = { choice: Choice; date: string }

const OPTIONS: { value: Choice; label: string }[] = [
  { value: 'done', label: 'Yaptım' },
  { value: 'keep', label: 'Kalsın' },
  { value: 'snooze', label: 'Ertele' },
]

/** Gün sonu analizi: bugünün bekleyen planlarını tek ekranda Yaptım / Kalsın / Ertele olarak işaretle. */
export function DayReviewPage() {
  const navigate = useNavigate()
  const today = todayISO()
  const { data, isPending, isError, refetch } = usePlans(today, today)
  const apply = useApplyDayReview()
  const [states, setStates] = useState<Record<string, State>>({})

  const all = data ?? []
  const pending = all.filter((p) => p.status === 'pending').sort(comparePlans)
  const doneCount = all.length - pending.length
  const tomorrow = addDaysISO(today, 1)

  const stateOf = (id: string): State => states[id] ?? { choice: 'keep', date: tomorrow }
  const patch = (id: string, next: Partial<State>) =>
    setStates((prev) => ({ ...prev, [id]: { ...stateOf(id), ...next } }))

  const picked = pending.map((p) => ({ plan: p, state: stateOf(p.id) }))
  const nDone = picked.filter((x) => x.state.choice === 'done').length
  const nSnooze = picked.filter((x) => x.state.choice === 'snooze').length
  const invalidSnooze = picked.some(
    (x) => x.state.choice === 'snooze' && (!isValidISODate(x.state.date) || x.state.date <= today),
  )

  function markAllDone() {
    setStates(Object.fromEntries(pending.map((p) => [p.id, { ...stateOf(p.id), choice: 'done' as const }])))
  }

  async function save() {
    const items: ReviewAction[] = []
    for (const { plan, state } of picked) {
      if (state.choice === 'done') items.push({ plan, action: 'done' })
      else if (state.choice === 'snooze') items.push({ plan, action: 'snooze', date: state.date })
    }
    try {
      if (items.length > 0) await apply.mutateAsync(items)
      void navigate('/', { replace: true })
    } catch {
      // Hata aşağıda apply.isError ile gösterilir.
    }
  }

  return (
    <div className="pb-40">
      <div className="px-4 pt-4">
        <h2 className="text-xl font-semibold tracking-tight">Bugün ne yaptın?</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatDayLongISO(today)}
          {data && ` · ${all.length} plan, ${doneCount} tamamlandı`}
        </p>
      </div>

      {isPending && (
        <div className="pt-4">
          <CardListSkeleton />
        </div>
      )}
      {isError && <ErrorState onRetry={() => void refetch()} />}

      {data && pending.length === 0 && (
        <EmptyState>
          {all.length === 0 ? 'Bugün için plan yok.' : 'Bugünün tüm planları tamamlandı.'}
        </EmptyState>
      )}

      {pending.length > 0 && (
        <>
          <div className="px-4 pt-3">
            <Button type="button" variant="secondary" className="min-h-11 gap-1.5 text-base" onClick={markAllDone}>
              <CheckCheck className="size-5" aria-hidden />
              Hepsini yaptım
            </Button>
          </div>
          <ul className="space-y-3 px-4 pt-4">
            {picked.map(({ plan, state }) => (
              <li key={plan.id}>
                <ReviewRow
                  plan={plan}
                  state={state}
                  today={today}
                  onChange={(next) => patch(plan.id, next)}
                />
              </li>
            ))}
          </ul>

          <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
            {apply.isError && (
              <p role="alert" className="pb-2 text-sm text-destructive">
                Kaydedilemedi. Bağlantını kontrol edip tekrar dene.
              </p>
            )}
            <Button
              type="button"
              className="h-12 w-full text-base"
              disabled={apply.isPending || invalidSnooze}
              onClick={() => void save()}
            >
              {apply.isPending
                ? 'Kaydediliyor…'
                : `Kaydet · ${nDone} yapıldı${nSnooze > 0 ? `, ${nSnooze} ertelendi` : ''}`}
            </Button>
            <p className="pt-1.5 text-center text-xs text-muted-foreground">
              "Kalsın" dediklerin yarına taşınır (Ders hariç).
            </p>
          </div>
        </>
      )}
    </div>
  )
}

function ReviewRow({
  plan,
  state,
  today,
  onChange,
}: {
  plan: Plan
  state: State
  today: string
  onChange: (next: Partial<State>) => void
}) {
  const meta = CATEGORIES[plan.category]
  const Icon = meta.icon
  const quick = [
    { label: 'Yarın', date: addDaysISO(today, 1) },
    { label: '2 gün', date: addDaysISO(today, 2) },
    { label: '1 hafta', date: addDaysISO(today, 7) },
  ]

  return (
    <div
      className={cn(
        'rounded-xl border bg-card p-3 text-card-foreground transition-colors',
        state.choice === 'done' && 'border-primary/40',
      )}
    >
      <div className="flex items-stretch gap-3">
        <span className="w-1 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Icon className="size-4 shrink-0" style={{ color: meta.color }} aria-label={meta.label} />
            <span className="truncate font-medium">{plan.title}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
            {timeLabel(plan) && <span className="tabular-nums">{timeLabel(plan)}</span>}
            {plan.amount !== null && meta.hasAmount && (
              <span className="font-medium text-foreground tabular-nums">{formatAmount(plan.amount)}</span>
            )}
          </div>
        </div>
        {state.choice === 'done' && <Check className="size-5 shrink-0 self-center text-primary" aria-hidden />}
      </div>

      <div role="radiogroup" aria-label={`${plan.title} durumu`} className="mt-3 grid grid-cols-3 gap-2">
        {OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={state.choice === o.value}
            onClick={() => onChange({ choice: o.value })}
            className={cn(
              'min-h-11 rounded-lg border text-sm font-medium transition-colors',
              state.choice === o.value
                ? 'border-transparent bg-primary text-primary-foreground'
                : 'bg-background text-foreground',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>

      {state.choice === 'snooze' && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-2">
            {quick.map((q) => (
              <button
                key={q.date}
                type="button"
                aria-pressed={state.date === q.date}
                onClick={() => onChange({ date: q.date })}
                className={cn(
                  'min-h-11 rounded-full border px-3.5 text-sm font-medium',
                  state.date === q.date ? 'border-transparent bg-secondary text-secondary-foreground' : 'bg-background',
                )}
              >
                {q.label}
              </button>
            ))}
          </div>
          <Input
            type="date"
            aria-label="Başka bir gün"
            min={addDaysISO(today, 1)}
            value={state.date}
            onChange={(e) => onChange({ date: e.target.value })}
          />
        </div>
      )}
    </div>
  )
}
