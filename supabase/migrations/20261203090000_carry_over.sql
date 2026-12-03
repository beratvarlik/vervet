-- Faz 6: yapılmayan planları bugüne taşı.
-- Bekleyen (pending) ve taşınabilir kategorideki (Ders hariç) geçmiş günlü planlar bugüne alınır.
-- carry_count, kaç gün taşındığını sayar; original_date ilk planlanan günü korur.
-- Idempotent: aynı gün tekrar çalışırsa değişen satır olmaz.

create function public.carry_over_plans()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Istanbul')::date;
  moved integer;
begin
  update public.plans
     set original_date = coalesce(original_date, date),
         carry_count = carry_count + (today - date),
         date = today
   where status = 'pending'
     and date < today
     and public.category_carries_over(category);
  get diagnostics moved = row_count;
  return moved;
end;
$$;

-- Yalnızca pg_cron (postgres) çalıştırsın; istemci rolleri çağıramasın.
revoke all on function public.carry_over_plans() from public, anon, authenticated;

-- Europe/Istanbul UTC+3 sabit: 00:05 yerel = 21:05 UTC.
select cron.schedule('carry-over-plans', '5 21 * * *', 'select public.carry_over_plans()');
