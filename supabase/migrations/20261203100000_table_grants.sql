-- Tablo yetkileri. RLS satırları zaten owner_id ile sınırlar; bu dosya rollerin tabloya
-- erişebilmesi için gereken SQL yetkilerini açıkça verir (yeni projelerde otomatik verilmeyebilir).
-- anon hiçbir şeye erişemez (init migration'da revoke edilmişti). Idempotent.

grant usage on schema public to authenticated, service_role;

-- Uygulama (oturum açmış kullanıcı): RLS ile kendi satırları.
grant select, insert, update, delete
  on public.plans, public.series, public.settings, public.push_subscriptions
  to authenticated;
grant select on public.notification_log to authenticated;

-- Edge Function'lar (pair, notify): service_role.
grant all
  on public.plans, public.series, public.settings, public.push_subscriptions, public.notification_log
  to service_role;
