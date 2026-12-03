import { ExternalLink, MapPin, Pencil } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { ErrorState } from '@/components/QueryStates'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { CATEGORIES } from '@/lib/categories'
import { formatDayLongISO } from '@/lib/date'
import { usePlanSheet } from '@/lib/plan-sheet-context'
import { formatAmount, timeLabel, usePlan } from '@/lib/plans'

export function PlanPage() {
  const { id } = useParams<{ id: string }>()
  const { data: plan, isPending, isError, refetch } = usePlan(id)
  const { openEdit } = usePlanSheet()

  if (isPending) return <Skeleton className="m-4 h-40 rounded-xl" />
  if (isError) return <ErrorState onRetry={() => void refetch()} />
  if (!plan) {
    return (
      <div className="p-4 text-center">
        <p className="text-muted-foreground">Plan bulunamadı.</p>
        <Link to="/" className="mt-2 inline-block min-h-11 py-3 text-primary">
          Bugüne dön
        </Link>
      </div>
    )
  }

  const meta = CATEGORIES[plan.category]
  const Icon = meta.icon

  return (
    <div className="flex flex-col gap-4 p-4 pb-28">
      <div className="flex items-start gap-3">
        <Icon className="mt-1 size-5 shrink-0" style={{ color: meta.color }} aria-label={meta.label} />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold break-words">{plan.title}</h1>
          <p className="text-sm text-muted-foreground">{meta.label}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 gap-1.5 px-3 text-base"
          onClick={() => openEdit(plan)}
        >
          <Pencil className="size-4" aria-hidden />
          Düzenle
        </Button>
      </div>

      <dl className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <div>
          <dt className="text-sm text-muted-foreground">Zaman</dt>
          <dd>
            {formatDayLongISO(plan.date)} · <span className="tabular-nums">{timeLabel(plan)}</span>
          </dd>
        </div>
        {meta.hasAmount && plan.amount !== null && (
          <div>
            <dt className="text-sm text-muted-foreground">Tutar</dt>
            <dd className="font-medium tabular-nums">{formatAmount(plan.amount)}</dd>
          </div>
        )}
        {plan.location && (
          <div>
            <dt className="text-sm text-muted-foreground">Konum</dt>
            <dd className="inline-flex items-center gap-1">
              <MapPin className="size-4" aria-hidden />
              {plan.location}
            </dd>
          </div>
        )}
        {plan.url && (
          <div>
            <dt className="text-sm text-muted-foreground">Link</dt>
            <dd>
              <a
                href={plan.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1 break-all text-primary"
              >
                {plan.url}
                <ExternalLink className="size-4 shrink-0" aria-hidden />
              </a>
            </dd>
          </div>
        )}
        {plan.details && (
          <div>
            <dt className="text-sm text-muted-foreground">Not</dt>
            <dd className="whitespace-pre-wrap">{plan.details}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}
