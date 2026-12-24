import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { useLocation } from 'react-router'

import { usePush, type PushStatus } from '@/lib/push'

import { ErrorState } from '@/components/QueryStates'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { CATEGORIES, CATEGORY_ORDER } from '@/lib/categories'
import {
  MAX_DIGESTS,
  MAX_SHOPPING_TIMES,
  defaultRemindPlaceholder,
  settingsFormSchema,
  settingsToForm,
  useSaveSettings,
  useSettings,
  type SettingsFormValues,
  type SettingsRow,
} from '@/lib/settings'

export function SettingsPage() {
  const { data, isPending, isError, refetch } = useSettings()

  if (isPending) return <Skeleton className="m-4 h-64 rounded-xl" />
  if (isError) return <ErrorState onRetry={() => void refetch()} />
  if (!data) {
    return <p className="p-4 text-center text-muted-foreground">Ayarlar bulunamadı.</p>
  }
  return (
    <>
      <NotificationsSection />
      <SettingsForm row={data} />
    </>
  )
}

const PUSH_MESSAGES: Record<PushStatus, string> = {
  unsupported:
    "Bu tarayıcı bildirimleri desteklemiyor. iPhone'da uygulamayı Paylaş → Ana Ekrana Ekle ile ekleyip oradan aç.",
  unconfigured: 'Bildirim anahtarı tanımlı değil (VITE_VAPID_PUBLIC_KEY).',
  denied: 'Bildirim izni reddedilmiş. Cihaz ayarlarından Vervet için izin ver.',
  off: 'Bu cihazda bildirimler kapalı.',
  on: 'Bu cihazda bildirimler açık.',
}

function NotificationsSection() {
  const { status, busy, error, enable, disable } = usePush()
  const canToggle = status === 'off' || status === 'on'

  return (
    <div className="px-4 pt-4">
      <Section title="Bildirimler" hint={PUSH_MESSAGES[status]}>
        {canToggle && (
          <Button
            type="button"
            variant={status === 'on' ? 'outline' : 'default'}
            className="h-12 text-base"
            disabled={busy}
            onClick={() => void (status === 'on' ? disable() : enable())}
          >
            {status === 'on' ? 'Bildirimleri kapat' : 'Bildirimleri aç'}
          </Button>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            İşlem tamamlanamadı. Tekrar dene.
          </p>
        )}
      </Section>
    </div>
  )
}

function Section({
  id,
  title,
  hint,
  children,
}: {
  id?: string
  title: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className="flex scroll-mt-4 flex-col gap-3 rounded-xl border bg-card p-4">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

function SettingsForm({ row }: { row: SettingsRow }) {
  const save = useSaveSettings()
  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: settingsToForm(row),
  })
  const { register, control, handleSubmit, formState, reset } = form
  const { errors, isDirty } = formState
  const digests = useFieldArray({ control, name: 'digests' })
  const shoppingTimes = useFieldArray({ control, name: 'shoppingTimes' })

  // Eksik listesindeki "Değiştir" bağlantısı (/ayarlar#eksik-hatirlatma) ilgili bölüme kaydırır.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])

  const onSubmit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({ id: row.id, values })
      reset(settingsToForm(saved))
    } catch {
      // Hata save.isError ile gösterilir.
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 p-4 pb-28">
      <Section
        title="Plan özeti"
        hint="Seçtiğin saatlerde bugünün ya da yarının planları bildirim olarak gelir. Gün sonu: bugünkü planları tek ekranda işaretlemen için 'Bugün ne yaptın?' bildirimi gelir."
      >
        {digests.fields.length === 0 && (
          <p className="text-sm text-muted-foreground">Özet bildirimi kapalı.</p>
        )}
        {digests.fields.map((f, i) => (
          <div key={f.id} className="flex items-start gap-2">
            <Field label="Saat" htmlFor={`digest-time-${i}`} error={errors.digests?.[i]?.time?.message} className="flex-1">
              <Input id={`digest-time-${i}`} type="time" {...register(`digests.${i}.time`)} />
            </Field>
            <Field label="Kapsam" htmlFor={`digest-scope-${i}`} className="flex-1">
              <select
                id={`digest-scope-${i}`}
                className="block min-h-11 w-full rounded-lg border bg-background px-3 text-base"
                {...register(`digests.${i}.scope`)}
              >
                <option value="today">Bugün</option>
                <option value="tomorrow">Yarın</option>
                <option value="review">Gün sonu (Bugün ne yaptın?)</option>
              </select>
            </Field>
            <Button
              type="button"
              variant="ghost"
              className="mt-[1.65rem] size-11"
              aria-label="Özeti kaldır"
              onClick={() => digests.remove(i)}
            >
              <Trash2 className="size-5" aria-hidden />
            </Button>
          </div>
        ))}
        {digests.fields.length < MAX_DIGESTS && (
          <Button
            type="button"
            variant="outline"
            className="h-11 gap-1.5 text-base"
            onClick={() => digests.append({ time: '09:00', scope: 'today' })}
          >
            <Plus className="size-4" aria-hidden />
            Saat ekle
          </Button>
        )}
      </Section>

      <Section
        id="eksik-hatirlatma"
        title="Eksik listesi hatırlatması"
        hint="Listede eksik varsa her gün bu saatlerde bildirim gelir. Liste boşsa gelmez."
      >
        {shoppingTimes.fields.length === 0 && (
          <p className="text-sm text-muted-foreground">Eksik listesi hatırlatması kapalı.</p>
        )}
        {shoppingTimes.fields.map((f, i) => (
          <div key={f.id} className="flex items-start gap-2">
            <Field
              label="Saat"
              htmlFor={`shopping-time-${i}`}
              error={errors.shoppingTimes?.[i]?.time?.message}
              className="flex-1"
            >
              <Input id={`shopping-time-${i}`} type="time" {...register(`shoppingTimes.${i}.time`)} />
            </Field>
            <Button
              type="button"
              variant="ghost"
              className="mt-[1.65rem] size-11"
              aria-label="Hatırlatmayı kaldır"
              onClick={() => shoppingTimes.remove(i)}
            >
              <Trash2 className="size-5" aria-hidden />
            </Button>
          </div>
        ))}
        {shoppingTimes.fields.length < MAX_SHOPPING_TIMES && (
          <Button
            type="button"
            variant="outline"
            className="h-11 gap-1.5 text-base"
            onClick={() => shoppingTimes.append({ time: '18:00' })}
          >
            <Plus className="size-4" aria-hidden />
            Saat ekle
          </Button>
        )}
      </Section>

      <Section
        title="Plandan önce hatırlatma"
        hint="Plan saatinden kaç dakika önce haber verilsin. Boş bırakırsan o kategori için hatırlatma gelmez."
      >
        {CATEGORY_ORDER.map((c) => (
          <Field
            key={c}
            label={`${CATEGORIES[c].label} (dk)`}
            htmlFor={`remind-${c}`}
            error={errors.remind?.[c]?.message}
          >
            <Input
              id={`remind-${c}`}
              inputMode="numeric"
              placeholder={defaultRemindPlaceholder(c)}
              {...register(`remind.${c}`)}
            />
          </Field>
        ))}
        <Field
          label="Ödemelerde kaç gün önce haber ver"
          htmlFor="payment-days"
          error={errors.paymentDays?.message}
        >
          <Input id="payment-days" inputMode="numeric" {...register('paymentDays')} />
        </Field>
      </Section>

      <Section title="Sessiz saatler" hint="Bu aralıkta bildirim gönderilmez.">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Başlangıç" htmlFor="quiet-start" error={errors.quietStart?.message}>
            <Input id="quiet-start" type="time" {...register('quietStart')} />
          </Field>
          <Field label="Bitiş" htmlFor="quiet-end" error={errors.quietEnd?.message}>
            <Input id="quiet-end" type="time" {...register('quietEnd')} />
          </Field>
        </div>
      </Section>

      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          Kaydedilemedi. Bağlantını kontrol edip tekrar dene.
        </p>
      )}
      {save.isSuccess && !isDirty && (
        <p role="status" className="text-sm text-muted-foreground">
          Kaydedildi.
        </p>
      )}
      <Button type="submit" className="h-12 text-base" disabled={!isDirty || save.isPending}>
        {save.isPending ? 'Kaydediliyor…' : 'Kaydet'}
      </Button>
    </form>
  )
}
