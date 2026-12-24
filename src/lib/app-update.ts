import { queryClient } from './query-client'

/** Yenileme yarım kalmış bir işi silecekse false: açık sheet, dolu alan, gün sonu seçimleri, süren kayıt. */
function safeToReload(): boolean {
  if (location.pathname === '/gun-sonu' || location.pathname === '/p') return false
  if (queryClient.isMutating() > 0) return false
  if (document.querySelector('[role="dialog"]')) return false
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
  return ![...fields].some((f) => f === document.activeElement || f.value !== '')
}

/**
 * Ana ekrandaki uygulama çoğu zaman yeniden yüklenmeden öne gelir; o yüzden her öne gelişte
 * yeni sürüm sorulur. Yeni service worker devralınca sayfa ilk güvenli anda yenilenir.
 */
export function watchAppUpdates() {
  if (!('serviceWorker' in navigator)) return
  const sw = navigator.serviceWorker
  // İlk kurulumda da controllerchange gelir; o bir güncelleme değildir.
  let controlled = sw.controller !== null
  let pending = false

  const reloadIfReady = () => {
    if (!pending || !safeToReload()) return
    pending = false
    location.reload()
  }

  sw.addEventListener('controllerchange', () => {
    if (controlled) pending = true
    controlled = true
    reloadIfReady()
  })

  document.addEventListener('visibilitychange', () => {
    reloadIfReady()
    if (document.visibilityState !== 'visible') return
    // Çevrimdışıyken hata verir; bir sonraki öne gelişte yeniden denenir.
    sw.getRegistration()
      .then((reg) => reg?.update())
      .catch(() => {})
  })
}
