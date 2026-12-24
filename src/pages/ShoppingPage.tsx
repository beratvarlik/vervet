import { Bell, ChevronDown, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { CardListSkeleton, EmptyState, ErrorState } from '@/components/QueryStates'
import { ShoppingRow } from '@/components/ShoppingRow'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { parseShoppingTimes, useSettings } from '@/lib/settings'
import {
  MAX_ITEM_LENGTH,
  cleanTitle,
  isOnList,
  useAddItem,
  useBoughtItems,
  useOpenItems,
} from '@/lib/shopping'
import { cn } from '@/lib/utils'

export function ShoppingPage() {
  const { data, isPending, isError, refetch } = useOpenItems()

  return (
    <div className="pb-8">
      <div className="sticky top-0 z-10 border-b bg-background/95 px-4 py-3 backdrop-blur">
        <AddForm />
      </div>

      <ReminderLink />

      {isPending && <CardListSkeleton />}
      {isError && (
        <ErrorState message="Eksik listesi yüklenemedi." onRetry={() => void refetch()} />
      )}
      {data?.length === 0 && <EmptyState>Evde eksik yok.</EmptyState>}
      {data && data.length > 0 && (
        <ul className="mx-4 divide-y overflow-hidden rounded-xl border bg-card">
          {data.map((item) => (
            <ShoppingRow key={item.id} item={item} deletable />
          ))}
        </ul>
      )}

      <Bought />
    </div>
  )
}

function AddForm() {
  const { data: open } = useOpenItems()
  const add = useAddItem()
  const [text, setText] = useState('')
  const [duplicate, setDuplicate] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const title = cleanTitle(text)
    if (!title) return
    if (open && isOnList(open, title)) {
      setDuplicate(true)
      return
    }
    // Alan hemen boşalır ki art arda yazılabilsin; hata olursa yazılan geri gelir.
    setText('')
    try {
      await add.mutateAsync(title)
    } catch {
      setText((current) => current || title)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)}>
      <div className="flex gap-2">
        <Input
          aria-label="Eksik ekle"
          placeholder="Ne eksik? Örn. tereyağı"
          enterKeyHint="done"
          autoComplete="off"
          maxLength={MAX_ITEM_LENGTH}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setDuplicate(false)
          }}
        />
        <Button type="submit" className="size-11" aria-label="Listeye ekle" disabled={!cleanTitle(text)}>
          <Plus className="size-5" aria-hidden />
        </Button>
      </div>
      {duplicate && open && isOnList(open, cleanTitle(text)) && (
        <p role="status" className="pt-2 text-sm text-muted-foreground">
          Bu zaten listede.
        </p>
      )}
      {add.isError && (
        <p role="alert" className="pt-2 text-sm text-destructive">
          Eklenemedi. Bağlantını kontrol edip tekrar dene.
        </p>
      )}
    </form>
  )
}

/** Hatırlatma saatlerini gösterir; dokununca Ayarlar'daki ilgili bölüme gider. */
function ReminderLink() {
  const { data } = useSettings()
  if (!data) return <div className="h-4" />
  const times = parseShoppingTimes(data.shopping_times)
  return (
    <Link
      to="/ayarlar#eksik-hatirlatma"
      className="flex min-h-11 items-center gap-2 px-4 py-2 text-sm text-muted-foreground"
    >
      <Bell className="size-4 shrink-0" aria-hidden />
      <span className="flex-1">
        {times.length > 0 ? `Her gün ${times.join(', ')} hatırlatılır` : 'Hatırlatma kapalı'}
      </span>
      <span className="font-medium text-primary">Değiştir</span>
    </Link>
  )
}

/** Katlanır "Alınanlar" bölümü; dokununca ürün listeye geri döner. */
function Bought() {
  const { data } = useBoughtItems()
  const [open, setOpen] = useState(false)
  if (!data || data.length === 0) return null
  return (
    <section className="pt-5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between px-4 text-sm font-semibold text-muted-foreground"
      >
        <span>Son alınanlar ({data.length})</span>
        <ChevronDown className={cn('size-5 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ul className="mx-4 mt-1 divide-y overflow-hidden rounded-xl border bg-card">
          {data.map((item) => (
            <ShoppingRow key={item.id} item={item} deletable />
          ))}
        </ul>
      )}
    </section>
  )
}
