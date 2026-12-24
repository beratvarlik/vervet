import { Check, X } from 'lucide-react'

import { useDeleteItem, useSetItemBought, type ShoppingItem } from '@/lib/shopping'
import { cn } from '@/lib/utils'

/** Eksik listesi satırı: dokununca alındı/geri al; deletable ise sağda sil butonu. */
export function ShoppingRow({ item, deletable }: { item: ShoppingItem; deletable?: boolean }) {
  const setBought = useSetItemBought()
  const del = useDeleteItem()
  const bought = item.bought_at !== null
  const busy = setBought.isPending || del.isPending

  return (
    <li>
      <div className="flex items-center">
        <button
          type="button"
          role="checkbox"
          aria-checked={bought}
          disabled={busy}
          onClick={() => setBought.mutate({ id: item.id, bought: !bought })}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left active:bg-accent disabled:opacity-50"
        >
          <span
            className={cn(
              'flex size-6 shrink-0 items-center justify-center rounded-full border-2',
              bought ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50',
            )}
            aria-hidden
          >
            {bought && <Check className="size-4" />}
          </span>
          <span className={cn('min-w-0 break-words', bought && 'text-muted-foreground line-through')}>
            {item.title}
          </span>
        </button>
        {deletable && (
          <button
            type="button"
            aria-label={`${item.title}: sil`}
            disabled={busy}
            onClick={() => del.mutate(item.id)}
            className="flex size-12 shrink-0 items-center justify-center text-muted-foreground active:bg-accent disabled:opacity-50"
          >
            <X className="size-5" aria-hidden />
          </button>
        )}
      </div>
      {(setBought.isError || del.isError) && (
        <p role="alert" className="px-3 pb-2 text-sm text-destructive">
          Kaydedilemedi. Tekrar dene.
        </p>
      )}
    </li>
  )
}
