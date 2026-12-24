import { useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { useDeletePlan } from '@/lib/plan-mutations'
import type { Plan } from '@/lib/plans'

type DeletePlanSheetProps = {
  plan: Plan
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DeletePlanSheet({ plan, open, onOpenChange }: DeletePlanSheetProps) {
  const del = useDeletePlan()
  const navigate = useNavigate()

  async function run(scope: 'one' | 'following') {
    try {
      await del.mutateAsync({ plan, scope })
      onOpenChange(false)
      void navigate('/', { replace: true })
    } catch {
      // Hata aşağıda del.isError ile gösterilir.
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Plan silinsin mi?</DrawerTitle>
          <DrawerDescription>“{plan.title}” kalıcı olarak silinecek.</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {del.isError && (
            <p role="alert" className="text-sm text-destructive">
              Silinemedi. Bağlantını kontrol edip tekrar dene.
            </p>
          )}
          <Button
            type="button"
            variant="destructive"
            className="h-12 text-base"
            disabled={del.isPending}
            onClick={() => void run('one')}
          >
            {plan.series_id ? 'Sadece bu planı sil' : 'Sil'}
          </Button>
          {plan.series_id && (
            <Button
              type="button"
              variant="destructive"
              className="h-12 text-base"
              disabled={del.isPending}
              onClick={() => void run('following')}
            >
              Bu ve sonraki tekrarları sil
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className="h-12 text-base"
            onClick={() => onOpenChange(false)}
          >
            Vazgeç
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
