-- Canlıya alırken BİR KEZ çalıştırılır (SQL Editor). Migration değil: gizli değerler içerir.
-- 1) <PROJE_REF> ve <CRON_SECRET> yerlerini doldur. CRON_SECRET, `supabase secrets set CRON_SECRET=...`
--    ile fonksiyona verdiğin değerle aynı olmalı. Bu dosyayı doldurulmuş hâliyle repoya EKLEME.
-- 2) Her dakika notify fonksiyonunu çağırır (özet, plan ve ödeme hatırlatmaları).

select cron.schedule(
  'notify-every-minute',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJE_REF>.supabase.co/functions/v1/notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<CRON_SECRET>'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- Durdurmak için: select cron.unschedule('notify-every-minute');
