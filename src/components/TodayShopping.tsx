import { Link } from 'react-router'

import { ShoppingRow } from '@/components/ShoppingRow'
import { useOpenItems } from '@/lib/shopping'

const VISIBLE = 5

/** Bugün görünümündeki "Evde eksikler" bölümü. Liste boşsa görünmez. */
export function TodayShopping() {
  const { data } = useOpenItems()
  if (!data || data.length === 0) return null
  const hidden = data.length - VISIBLE

  return (
    <section className="pt-5">
      <h2 className="px-4 pb-2 text-sm font-semibold text-muted-foreground">
        Evde eksikler ({data.length})
      </h2>
      <div className="mx-4 overflow-hidden rounded-xl border bg-card">
        <ul className="divide-y">
          {data.slice(0, VISIBLE).map((item) => (
            <ShoppingRow key={item.id} item={item} />
          ))}
        </ul>
        <Link
          to="/eksikler"
          className="flex min-h-11 items-center justify-center border-t text-sm font-medium text-primary active:bg-accent"
        >
          {hidden > 0 ? `+${hidden} eksik daha` : 'Listeyi aç'}
        </Link>
      </div>
    </section>
  )
}
