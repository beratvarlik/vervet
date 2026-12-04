import { zodResolver } from '@hookform/resolvers/zod'
import { addMonths, addWeeks, addYears, format, parseISO } from 'date-fns'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'

import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { Field, Input, Textarea } from '@/components/ui/field'
import { CATEGORIES, CATEGORY_ORDER, type PlanCategory } from '@/lib/categories'
import { formatDayLongISO } from '@/lib/date'
import {
  emptyFormValues,
  REPEAT_LABELS,
  isRecurringCategory,
  repeatDates,
  planFormSchema,
  planToFormValues,
  type PlanFormValues,
} from '@/lib/plan-form'
import { useSavePlan } from '@/lib/plan-mutations'
import type { Plan } from '@/lib/plans'
import { cn } from '@/lib/utils'

function defaultRepeatUntil(date: string, repeat: 'weekly' | 'monthly' | 'yearly'): string {
  const base = parseISO(date || format(new Date(), 'yyyy-MM-dd'))
  const end = repeat === 'weekly' ? addWeeks(base, 12) : repeat === 'monthly' ? addMonths(base, 11) : addYears(base, 2)
  return format(end, 'yyyy-MM-dd')
}

export type PlanSheetTarget =
  | { mode: 'create'; date: string }
  | { mode: 'edit'; plan: Plan }

type PlanSheetProps = {
  target: PlanSheetTarget | null
  onClose: () => void
}

export function PlanSheet({ target, onClose }: PlanSheetProps) {
  return (
    <Drawer open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent className="max-h-[92dvh]!">
        {target && <PlanForm key={target.mode === 'edit' ? target.plan.id : 'new'} target={target} onClose={onClose} />}
      </DrawerContent>
    </Drawer>
  )
}

function PlanForm({ target, onClose }: { target: PlanSheetTarget; onClose: () => void }) {
  const isEdit = target.mode === 'edit'
  const save = useSavePlan()

  const form = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: isEdit ? planToFormValues(target.plan) : emptyFormValues(target.date),
  })
  const { register, control, handleSubmit, watch, setValue, formState } = form
  const { errors } = formState

  const category = watch('category') as PlanCategory
  const startTime = watch('startTime')
  const hasAmount = CATEGORIES[category].hasAmount
  const repeat = watch('repeat')
  const repeatUntil = watch('repeatUntil')
  const date = watch('date')
  const showRepeat = !isEdit && isRecurringCategory(category)
  const repeatCount =
    showRepeat && repeat !== 'none' && repeatUntil >= date && repeatUntil
      ? repeatDates(date, repeat, repeatUntil).length
      : 0

  // Saat silinirse bitiş saati de anlamsız olur.
  useEffect(() => {
    if (!startTime || hasAmount) setValue('endTime', '')
    if (hasAmount) setValue('startTime', '')
  }, [startTime, hasAmount, setValue])

  const onSubmit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: isEdit ? target.plan.id : undefined, values })
      onClose()
    } catch {
      // Hata aşağıda save.isError ile gösterilir; form açık kalır.
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DrawerHeader>
        <DrawerTitle>{isEdit ? 'Planı düzenle' : 'Yeni plan'}</DrawerTitle>
        <DrawerDescription>{formatDayLongISO(watch('date') || '2000-01-01')}</DrawerDescription>
      </DrawerHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-4">
        <Field label="Başlık" htmlFor="plan-title" error={errors.title?.message}>
          <Input
            id="plan-title"
            autoComplete="off"
            placeholder="Ne yapacaksın?"
            aria-invalid={!!errors.title}
            {...register('title')}
          />
        </Field>

        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-sm font-medium text-muted-foreground">Kategori</legend>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_ORDER.map((c) => {
                  const meta = CATEGORIES[c]
                  const Icon = meta.icon
                  const active = field.value === c
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={active}
                      onClick={() => field.onChange(c)}
                      className={cn(
                        'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors',
                        active ? 'border-transparent text-white' : 'bg-background text-foreground',
                      )}
                      style={active ? { backgroundColor: meta.color } : undefined}
                    >
                      <Icon className="size-4" style={active ? undefined : { color: meta.color }} aria-hidden />
                      {meta.label}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )}
        />

        <Field label="Gün" htmlFor="plan-date" error={errors.date?.message}>
          <Input id="plan-date" type="date" aria-invalid={!!errors.date} {...register('date')} />
        </Field>

        {showRepeat && (
          <>
            <Controller
              control={control}
              name="repeat"
              render={({ field }) => (
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="mb-1.5 text-sm font-medium text-muted-foreground">Periyot</legend>
                  <div className="flex flex-wrap gap-2">
                    {(['none', 'weekly', 'monthly', 'yearly'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={field.value === r}
                        onClick={() => {
                          field.onChange(r)
                          if (r !== 'none' && !repeatUntil) {
                            setValue('repeatUntil', defaultRepeatUntil(date, r))
                          }
                        }}
                        className={cn(
                          'inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition-colors',
                          field.value === r
                            ? 'border-transparent bg-primary text-primary-foreground'
                            : 'bg-background text-foreground',
                        )}
                      >
                        {r === 'none' ? 'Tek seferlik' : REPEAT_LABELS[r]}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
            />
            {repeat !== 'none' && (
              <Field label="Şu güne kadar tekrarla" htmlFor="plan-repeat-until" error={errors.repeatUntil?.message}>
                <Input
                  id="plan-repeat-until"
                  type="date"
                  min={date}
                  aria-invalid={!!errors.repeatUntil}
                  {...register('repeatUntil')}
                />
              </Field>
            )}
            {repeatCount > 0 && (
              <p className="-mt-2 text-sm text-muted-foreground">
                Takvime {repeatCount} plan eklenecek.
              </p>
            )}
          </>
        )}

        {!hasAmount && (
        <>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Başlangıç (opsiyonel)" htmlFor="plan-start" error={errors.startTime?.message}>
            <Input id="plan-start" type="time" aria-invalid={!!errors.startTime} {...register('startTime')} />
          </Field>
          <Field label="Bitiş (opsiyonel)" htmlFor="plan-end" error={errors.endTime?.message}>
            <Input
              id="plan-end"
              type="time"
              disabled={!startTime}
              aria-invalid={!!errors.endTime}
              {...register('endTime')}
            />
          </Field>
        </div>
        {!startTime && (
          <p className="-mt-2 text-sm text-muted-foreground">Saat girmezsen plan tüm gün olur.</p>
        )}
        </>
        )}

        {hasAmount && (
          <Field label="Tutar (₺)" htmlFor="plan-amount" error={errors.amount?.message}>
            <Input
              id="plan-amount"
              inputMode="decimal"
              placeholder="0,00"
              aria-invalid={!!errors.amount}
              {...register('amount')}
            />
          </Field>
        )}

        <Field label="Konum" htmlFor="plan-location" error={errors.location?.message}>
          <Input id="plan-location" autoComplete="off" {...register('location')} />
        </Field>

        <Field label="Link" htmlFor="plan-url" error={errors.url?.message}>
          <Input
            id="plan-url"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="https://"
            aria-invalid={!!errors.url}
            {...register('url')}
          />
        </Field>

        <Field label="Not" htmlFor="plan-details" error={errors.details?.message}>
          <Textarea id="plan-details" {...register('details')} />
        </Field>
      </div>

      <div className="flex flex-col gap-2 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {save.isError && (
          <p role="alert" className="text-sm text-destructive">
            Kaydedilemedi. Bağlantını kontrol edip tekrar dene.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" className="h-11 text-base" onClick={onClose}>
            Vazgeç
          </Button>
          <Button type="submit" className="h-11 text-base" disabled={save.isPending}>
            {save.isPending ? 'Kaydediliyor…' : 'Kaydet'}
          </Button>
        </div>
      </div>
    </form>
  )
}
