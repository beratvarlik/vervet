import { Plus } from 'lucide-react'
import { Outlet, useLocation, useSearchParams } from 'react-router'

import { AppHeader } from '@/components/AppHeader'
import { TabBar } from '@/components/TabBar'
import { Button } from '@/components/ui/button'
import { isValidISODate, todayISO } from '@/lib/date'
import { PlanSheetProvider, usePlanSheet } from '@/lib/plan-sheet-context'

export function AppShell() {
  return (
    <PlanSheetProvider>
      <Shell />
    </PlanSheetProvider>
  )
}

function Shell() {
  const { openCreate } = usePlanSheet()
  const { pathname } = useLocation()
  const [params] = useSearchParams()

  // Bugün görünümünde seçili gün varsa yeni plan o güne eklenir; değilse bugüne.
  function addPlan() {
    const gun = params.get('gun')
    openCreate(pathname === '/' && isValidISODate(gun) ? gun : todayISO())
  }

  return (
    <div className="relative flex h-dvh flex-col bg-background">
      <AppHeader />

      <main className="flex-1 overflow-y-auto overscroll-contain pl-safe-left pr-safe-right">
        <Outlet />
      </main>

      {/* Sağ altta + butonu: tab bar'ın (56px + safe-area) hemen üstünde. */}
      {/* Eksik listesinin kendi ekleme alanı, gün sonunun altta Kaydet çubuğu var; orada gösterilmez. */}
      {pathname !== '/eksikler' && pathname !== '/gun-sonu' && (
        <Button
          type="button"
          size="icon"
          aria-label="Plan ekle"
          onClick={addPlan}
          className="absolute right-[max(1rem,env(safe-area-inset-right))] bottom-[calc(3.5rem+env(safe-area-inset-bottom)+1rem)] size-14 rounded-full bg-brand shadow-lg hover:bg-brand/90"
        >
          <Plus className="size-7" aria-hidden />
        </Button>
      )}

      <TabBar />
    </div>
  )
}
