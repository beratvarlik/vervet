import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react'

import { PlanSheet, type PlanSheetTarget } from '@/components/PlanSheet'
import type { Plan } from '@/lib/plans'

type PlanSheetApi = {
  openCreate: (date: string) => void
  openEdit: (plan: Plan) => void
}

const PlanSheetContext = createContext<PlanSheetApi | null>(null)

export function PlanSheetProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<PlanSheetTarget | null>(null)
  const openCreate = useCallback((date: string) => setTarget({ mode: 'create', date }), [])
  const openEdit = useCallback((plan: Plan) => setTarget({ mode: 'edit', plan }), [])
  const api = useMemo(() => ({ openCreate, openEdit }), [openCreate, openEdit])

  return (
    <PlanSheetContext value={api}>
      {children}
      <PlanSheet target={target} onClose={() => setTarget(null)} />
    </PlanSheetContext>
  )
}

export function usePlanSheet(): PlanSheetApi {
  const ctx = use(PlanSheetContext)
  if (!ctx) throw new Error('usePlanSheet, PlanSheetProvider içinde kullanılmalı')
  return ctx
}
