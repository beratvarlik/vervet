import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'
import type { Tables } from '@/types/db'

export type ShoppingItem = Tables<'shopping_items'>

export const MAX_ITEM_LENGTH = 80
/** "Alınanlar" bölümünde gösterilen en son kayıt sayısı. */
const BOUGHT_LIMIT = 20

const KEY = ['shopping']

/** Hâlâ alınması gerekenler; en son eklenen en üstte. */
export function useOpenItems() {
  return useQuery({
    queryKey: [...KEY, 'open'],
    queryFn: async (): Promise<ShoppingItem[]> => {
      const { data, error } = await supabase
        .from('shopping_items')
        .select('*')
        .is('bought_at', null)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

/** Son alınanlar; en son alınan en üstte. */
export function useBoughtItems() {
  return useQuery({
    queryKey: [...KEY, 'bought'],
    queryFn: async (): Promise<ShoppingItem[]> => {
      const { data, error } = await supabase
        .from('shopping_items')
        .select('*')
        .not('bought_at', 'is', null)
        .order('bought_at', { ascending: false })
        .limit(BOUGHT_LIMIT)
      if (error) throw error
      return data
    },
  })
}

/** Girilen metni sadeleştirir: baştaki/sondaki ve art arda boşluklar atılır. */
export function cleanTitle(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

/** Aynı ad (büyük/küçük harf farkı gözetmeden) listede zaten var mı? */
export function isOnList(items: ShoppingItem[], title: string): boolean {
  const wanted = title.toLocaleLowerCase('tr')
  return items.some((i) => i.title.toLocaleLowerCase('tr') === wanted)
}

export function useAddItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (title: string) => {
      const { error } = await supabase.from('shopping_items').insert({ title })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

/** Alındı / listeye geri al. */
export function useSetItemBought() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, bought }: { id: string; bought: boolean }) => {
      const { error } = await supabase
        .from('shopping_items')
        .update({ bought_at: bought ? new Date().toISOString() : null })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDeleteItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('shopping_items').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}
