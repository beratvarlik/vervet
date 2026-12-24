-- Eksik listesi: evde biten, marketten alınacak şeyler. Planlardan bağımsızdır; günü ve kategorisi yoktur.

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  bought_at timestamptz, -- null = hâlâ eksik
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index shopping_items_owner_open_idx
  on public.shopping_items (owner_id, created_at) where bought_at is null;

create trigger shopping_items_set_updated_at before update on public.shopping_items
  for each row execute function public.set_updated_at();

alter table public.shopping_items enable row level security;

create policy shopping_items_select_own on public.shopping_items for select to authenticated
  using (owner_id = (select auth.uid()));
create policy shopping_items_insert_own on public.shopping_items for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy shopping_items_update_own on public.shopping_items for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy shopping_items_delete_own on public.shopping_items for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.shopping_items from anon;
grant select, insert, update, delete on public.shopping_items to authenticated;
grant all on public.shopping_items to service_role;

-- Eksik listesi hatırlatmasının her gün gönderileceği saatler; boş dizi = kapalı.
alter table public.settings
  add column shopping_times jsonb not null default '["18:00"]'::jsonb,
  add constraint settings_shopping_times_is_array check (jsonb_typeof(shopping_times) = 'array');

-- Yeni bildirim türü.
alter table public.notification_log drop constraint notification_log_kind_check;
alter table public.notification_log add constraint notification_log_kind_check
  check (kind in ('digest', 'reminder', 'payment', 'shopping'));
