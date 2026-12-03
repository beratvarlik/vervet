import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { Input } from '@/components/ui/field'
import { addDaysISO, formatDayLongISO, isValidISODate, todayISO } from '@/lib/date'
import { useSnoozePlan } from '@/lib/plan-mutations'
import type { Plan } from '@/lib/plans'

type SnoozeSheetProps = {
  plan: Plan
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SnoozeSheet({ plan, open, onOpenChange }: SnoozeSheetProps) {
  const snooze = useSnoozePlan()
  const today = todayISO()
  const [custom, setCustom] = useState('')

  const options = [
    { label: 'Yarın', date: addDaysISO(today, 1) },
    { label: '2 gün sonra', date: addDaysISO(today, 2) },
    { label: '1 hafta sonra', date: addDaysISO(today, 7) },
  ]

  async function pick(date: string) {
    try {
      await snooze.mutateAsync({ plan, date })
      onOpenChange(false)
    } catch {
      // Hata aşağıda snooze.isError ile gösterilir.
    }
  }

  const customValid = isValidISODate(custom) && custom !== plan.date

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Planı ertele</DrawerTitle>
          <DrawerDescription>{plan.title}</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {options.map((o) => (
            <Button
              key={o.date}
              type="button"
              variant="outline"
              className="h-12 justify-between px-4 text-base"
              disabled={snooze.isPending}
              onClick={() => void pick(o.date)}
            >
              <span>{o.label}</span>
              <span className="text-muted-foreground">{formatDayLongISO(o.date)}</span>
            </Button>
          ))}
          <div className="mt-2 flex gap-2">
            <Input
              type="date"
              aria-label="Başka bir gün"
              min={addDaysISO(today, 1)}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
            <Button
              type="button"
              className="h-11 px-5 text-base"
              disabled={!customValid || snooze.isPending}
              onClick={() => void pick(custom)}
            >
              Ertele
            </Button>
          </div>
          {snooze.isError && (
            <p role="alert" className="text-sm text-destructive">
              Ertelenemedi. Bağlantını kontrol edip tekrar dene.
            </p>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
