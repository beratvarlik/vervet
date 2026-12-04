-- Düzenli Kazançlar kategorisi (Düzenli Ödemeler ile aynı işlev).
-- Yeni enum değeri aynı transaction'da kullanılamadığı için fonksiyon ayrı migration'da güncellenir.
alter type public.plan_category add value if not exists 'duzenli_kazanc';
