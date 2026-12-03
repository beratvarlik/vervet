import { useCallback, useEffect, useState } from 'react'

import { supabase } from '@/lib/supabase'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

export type PushStatus =
  | 'unsupported' // tarayıcı Web Push desteklemiyor (iOS'ta ana ekrana eklenmemiş olabilir)
  | 'unconfigured' // VITE_VAPID_PUBLIC_KEY yok
  | 'denied' // kullanıcı izni reddetmiş
  | 'off' // izin verilebilir, abone değil
  | 'on' // abone

function urlBase64ToBuffer(base64: string): ArrayBuffer {
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0))
  return bytes.buffer
}

function isSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready
  return reg.pushManager.getSubscription()
}

export function usePush() {
  const [status, setStatus] = useState<PushStatus>('off')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  const refresh = useCallback(async () => {
    if (!isSupported()) return setStatus('unsupported')
    if (!VAPID_PUBLIC_KEY) return setStatus('unconfigured')
    if (Notification.permission === 'denied') return setStatus('denied')
    setStatus((await currentSubscription()) ? 'on' : 'off')
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const enable = useCallback(async () => {
    if (!isSupported() || !VAPID_PUBLIC_KEY) return
    setBusy(true)
    setError(false)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') return
      const reg = await navigator.serviceWorker.ready
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToBuffer(VAPID_PUBLIC_KEY),
        }))
      const json = sub.toJSON()
      const { error: dbError } = await supabase.from('push_subscriptions').upsert(
        {
          endpoint: sub.endpoint,
          p256dh: json.keys?.p256dh ?? '',
          auth: json.keys?.auth ?? '',
          user_agent: navigator.userAgent.slice(0, 200),
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'endpoint' },
      )
      if (dbError) throw dbError
    } catch {
      setError(true)
    } finally {
      setBusy(false)
      await refresh()
    }
  }, [refresh])

  const disable = useCallback(async () => {
    setBusy(true)
    setError(false)
    try {
      const sub = await currentSubscription()
      if (sub) {
        const { error: dbError } = await supabase
          .from('push_subscriptions')
          .delete()
          .eq('endpoint', sub.endpoint)
        if (dbError) throw dbError
        await sub.unsubscribe()
      }
    } catch {
      setError(true)
    } finally {
      setBusy(false)
      await refresh()
    }
  }, [refresh])

  return { status, busy, error, enable, disable }
}
