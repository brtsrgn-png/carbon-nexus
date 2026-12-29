-- FAKTÖR KAYNAKLARI VE KAYIT ANLIK GÖRÜNTÜSÜ
-- schema.sql, scope_and_period_updates.sql ve (gerekiyorsa) fix_period_duplicates.sql
-- uygulandıktan SONRA, Supabase SQL Editor'de tek seferde çalıştırın.
-- Tekrar çalıştırmak güvenlidir. Hiçbir satır silinmez, eski kayıtların değeri değişmez.
--
-- Ne yapar?
--  1. Faktörlere kaynak, bağlantı, açıklama ve "aktif" alanlarını ekler.
--     Kaynağı ya da yılı olmayan faktör aktif edilemez.
--  2. Kaynağı resmî yayından okunmuş yeni faktörleri ekler. Eski, kaynaksız faktörler
--     pasif kalır: yeni girişte seçilemez, ama eski kayıtlar onlara bağlı kalır.
--  3. Hesabı veritabanında da yapar ve kullanılan faktörü kayıtla birlikte saklar.
--  4. Danışmana kendi şirketlerinin kaydını güncelleme izni verir.

begin;

-- ============================================================
-- 1. emission_factors: kaynak alanları
-- ============================================================
alter table emission_factors add column if not exists code text;
alter table emission_factors add column if not exists source_publication text;
alter table emission_factors add column if not exists source_url text;
alter table emission_factors add column if not exists source_note text;
alter table emission_factors add column if not exists is_active boolean not null default false;

create unique index if not exists emission_factors_code_key on emission_factors (code);

alter table emission_factors drop constraint if exists emission_factors_active_needs_source;
alter table emission_factors add constraint emission_factors_active_needs_source
  check (not is_active or (source_publication is not null and source_url is not null and year is not null));

-- ============================================================
-- 2. Kaynaklı faktörler
-- ============================================================
-- Kaynaklar (29.12.2026'da belgelerin kendisinden okundu):
--  * ETKB-EVÇED-FRM-042 Rev.01, hesaplama dönemi 2022, yayım 06.12.2024 (tCO2-eşd./MWh sütunu)
--  * UK Government GHG Conversion Factors 2026, flat file v1.2 (satır kimliği source_note'ta)
-- Birleşik Krallık değerleri Türkiye'ye özgü değildir; region = 'UK' olarak işaretlidir.
insert into emission_factors
  (code, source_name, group_name, variant_name, unit, factor_value, unit_multiplier, factor_basis,
   year, region, scope_type, source_publication, source_url, source_note, is_active)
select v.code, v.source_name, v.group_name, v.variant_name, v.unit, v.factor_value, v.unit_multiplier, v.factor_basis,
       v.year, v.region, v.scope_type, p.publication, p.url, v.note, true
from (values
  ('etkb-2022-elektrik-dagitim', 'Elektrik (Şebeke) - Dağıtım hattı', 'Elektrik (Şebeke)', 'Dağıtım hattı', 'kWh', 0.478::double precision, 0.001::double precision, 'ton', 2022, 'TR', 'scope2', 'etkb',
   'Dağıtım hattından bağlı tüketim noktası, tCO2-eşd./MWh. Çoğu işletme dağıtım hattına bağlıdır.'),
  ('etkb-2022-elektrik-iletim', 'Elektrik (Şebeke) - İletim hattı', 'Elektrik (Şebeke)', 'İletim hattı', 'kWh', 0.445, 0.001, 'ton', 2022, 'TR', 'scope2', 'etkb',
   'İletim hattından bağlı tüketim noktası, tCO2-eşd./MWh. Doğrudan iletim şebekesine bağlı büyük tesisler için.'),

  ('ukghg-2026-dogalgaz', 'Doğalgaz', null, null, 'm3', 2.04987, 1, 'kg', 2026, 'UK', 'scope1', 'uk',
   'Natural gas (100% mineral blend), 1_100_1005_1_1'),
  ('ukghg-2026-dizel-arac', 'Dizel (Araç)', null, null, 'lt', 2.66155, 1, 'kg', 2026, 'UK', 'scope1', 'uk',
   'Diesel (100% mineral diesel), 1_101_1012_8_1'),
  ('ukghg-2026-jenerator', 'Jeneratör Yakıt Tüketimi', null, null, 'lt', 2.66155, 1, 'kg', 2026, 'UK', 'scope1', 'uk',
   'Dizel jeneratör. Diesel (100% mineral diesel), 1_101_1012_8_1'),
  ('ukghg-2026-forklift-dizel', 'Forklift Yakıt Tüketimi (Dizel)', 'Forklift Yakıt Tüketimi', 'Dizel', 'lt', 2.66155, 1, 'kg', 2026, 'UK', 'scope1', 'uk',
   'Diesel (100% mineral diesel), 1_101_1012_8_1'),
  ('ukghg-2026-forklift-lpg', 'Forklift Yakıt Tüketimi (LPG)', 'Forklift Yakıt Tüketimi', 'LPG', 'kg', 2939.36095, 0.001, 'kg', 2026, 'UK', 'scope1', 'uk',
   'LPG, ton başına 2939,36095 kg CO2e, 1_100_1003_15_1'),
  ('ukghg-2026-yangin-co2', 'Yangın Tüpleri (CO2''li)', 'Yangın Tüpleri', 'CO2''li', 'kg', 1, 1, 'kg', 2026, 'UK', 'scope1', 'uk',
   'Boşalan CO2 miktarı. Kuru kimyevi tozlu tüpler için kullanılmaz. Carbon dioxide, 3_200_2002_3_1'),
  ('ukghg-2026-r410a', 'Soğutucu Gazlar (R410A)', 'Soğutucu Gazlar', 'R410A', 'kg', 1924, 1, 'kg', 2026, 'UK', 'scope1', 'uk',
   'IPCC AR5 GWP100. Yıl içinde kaçan ya da doldurulan gaz. 3_201_2158_3_1'),
  ('ukghg-2026-r32', 'Soğutucu Gazlar (R32)', 'Soğutucu Gazlar', 'R32', 'kg', 677, 1, 'kg', 2026, 'UK', 'scope1', 'uk',
   'IPCC AR5 GWP100. Yıl içinde kaçan ya da doldurulan gaz. 3_200_2014_3_1'),
  ('ukghg-2026-r134a', 'Soğutucu Gazlar (R134a)', 'Soğutucu Gazlar', 'R134a', 'kg', 1300, 1, 'kg', 2026, 'UK', 'scope1', 'uk',
   'IPCC AR5 GWP100. Yıl içinde kaçan ya da doldurulan gaz. 3_200_2026_3_1'),
  ('ukghg-2026-r407c', 'Soğutucu Gazlar (R407C)', 'Soğutucu Gazlar', 'R407C', 'kg', 1624, 1, 'kg', 2026, 'UK', 'scope1', 'uk',
   'IPCC AR5 GWP100. Yıl içinde kaçan ya da doldurulan gaz. 3_201_2137_3_1'),

  ('ukghg-2026-buhar', 'Satın Alınan Buhar', null, null, 'kWh', 0.17529, 1, 'kg', 2026, 'UK', 'scope2', 'uk',
   'District heat and steam, 10_401_4003_5_1. Miktar kWh olarak girilir; ton buhar için basınca bağlı çevrim gerekir.'),

  ('ukghg-2026-su', 'Su Tüketimi', null, null, 'm3', 0.1913, 1, 'kg', 2026, 'UK', 'scope3', 'uk',
   'Water supply, 17_404_4005_1_1'),
  ('ukghg-2026-atik-depolama', 'Giden Atıklar (Düzenli depolama)', 'Giden Atıklar', 'Düzenli depolama', 'kg', 520.58023, 0.001, 'kg', 2026, 'UK', 'scope3', 'uk',
   'Commercial and industrial waste, Landfill, ton başına 520,58023 kg CO2e, 20_507_5313_15_1'),
  ('ukghg-2026-atik-yakma', 'Giden Atıklar (Yakma)', 'Giden Atıklar', 'Yakma', 'kg', 4.65358, 0.001, 'kg', 2026, 'UK', 'scope3', 'uk',
   'Commercial and industrial waste, Combustion, ton başına 4,65358 kg CO2e, 20_507_5311_15_1'),
  ('ukghg-2026-servis', 'Ulaşım Kaynaklı (Servisler)', null, null, 'yolcu-km', 0.03948, 1, 'kg', 2026, 'UK', 'scope3', 'uk',
   'Coach, 25_314_3146_11_1. Miktar = yolcu sayısı x km.'),
  ('ukghg-2026-ucak', 'Uçak Seyahatleri', null, null, 'yolcu-km', 0.14253, 1, 'kg', 2026, 'UK', 'scope3', 'uk',
   'International, to/from non-UK, average passenger, With RF, 21_316_3178_11_1. Miktar = yolcu sayısı x km.')
) as v(code, source_name, group_name, variant_name, unit, factor_value, unit_multiplier, factor_basis, year, region, scope_type, pub, note)
join (values
  ('etkb', 'T.C. Enerji ve Tabii Kaynaklar Bakanlığı, Elektrik Emisyon Faktörleri Bilgi Formu',
   'https://enerji.gov.tr//Media/Dizin/EVCED/tr/ÇevreVeİklim/İklimDeğişikliği/EmisyonFaktorleri/2022_Uretim_Tuketim_EF.pdf'),
  ('uk', 'UK Government GHG Conversion Factors for Company Reporting',
   'https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026')
) as p(key, publication, url) on p.key = v.pub
on conflict (code) do nothing;

-- Kaynağı bulunamadığı için pasif kalanlar: Giden Kargolar, Gelen Kargolar ("adet" başına
-- resmî bir faktör yok), kuru tozlu yangın tüpleri ve ton cinsinden buhar.

-- ============================================================
-- 3. emission_entries: kullanılan faktörün anlık görüntüsü
-- ============================================================
-- Eski kayıtlarda bu alanlar boş kalır; kaynağı bilinmeyen değere kaynak yazılmaz.
alter table emission_entries add column if not exists factor_name text;
alter table emission_entries add column if not exists factor_unit text;
alter table emission_entries add column if not exists factor_value double precision;
alter table emission_entries add column if not exists factor_unit_multiplier double precision;
alter table emission_entries add column if not exists factor_basis text;
alter table emission_entries add column if not exists factor_year int;
alter table emission_entries add column if not exists factor_region text;
alter table emission_entries add column if not exists factor_publication text;
alter table emission_entries add column if not exists factor_url text;

-- Hesabı istemciye bırakmamak için sonuç burada yeniden hesaplanır.
create or replace function public.apply_emission_factor()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  f emission_factors%rowtype;
begin
  -- Miktar ve faktör değişmiyorsa eski kaydın değerine dokunma.
  if tg_op = 'UPDATE'
     and new.factor_id = old.factor_id
     and new.quantity = old.quantity
     and new.calculated_co2e = old.calculated_co2e then
    return new;
  end if;

  select * into f from emission_factors where id = new.factor_id;
  if not found then
    raise exception 'Emisyon faktörü bulunamadı.';
  end if;
  if not f.is_active then
    raise exception 'Bu faktörün doğrulanmış kaynağı yok, yeni kayıtta kullanılamaz.';
  end if;
  if new.quantity <= 0 or new.quantity = 'NaN'::double precision or new.quantity = 'Infinity'::double precision then
    raise exception 'Miktar sıfırdan büyük olmalıdır.';
  end if;

  new.calculated_co2e := new.quantity * f.unit_multiplier * f.factor_value
                         / case when f.factor_basis = 'ton' then 1 else 1000 end;
  new.scope_type := f.scope_type;
  new.factor_name := f.source_name;
  new.factor_unit := f.unit;
  new.factor_value := f.factor_value;
  new.factor_unit_multiplier := f.unit_multiplier;
  new.factor_basis := f.factor_basis;
  new.factor_year := f.year;
  new.factor_region := f.region;
  new.factor_publication := f.source_publication;
  new.factor_url := f.source_url;
  return new;
end;
$$;

drop trigger if exists apply_emission_factor on emission_entries;
create trigger apply_emission_factor
  before insert or update on emission_entries
  for each row execute function public.apply_emission_factor();

-- ============================================================
-- 4. Güncelleme izni (yalnızca danışmanın kendi şirketleri)
-- ============================================================
drop policy if exists "Consultants can update entries for their companies" on emission_entries;
create policy "Consultants can update entries for their companies" on emission_entries
  for update using (
    exists (
      select 1 from companies
      where companies.id = emission_entries.company_id
      and companies.consultant_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from companies
      where companies.id = emission_entries.company_id
      and companies.consultant_id = auth.uid()
    )
  );

commit;

-- Supabase API'sinin yeni sütunları hemen görmesi için.
notify pgrst, 'reload schema';
