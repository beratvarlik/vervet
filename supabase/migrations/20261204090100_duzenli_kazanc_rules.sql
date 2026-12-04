-- Kazanç kategorisi de tutar taşır (categories.ts ile aynı kural).
create or replace function public.category_has_amount(c public.plan_category)
returns boolean
language sql
immutable
parallel safe
as $$
  select c in ('duzenli_odeme', 'duzenli_kazanc', 'odeme');
$$;
