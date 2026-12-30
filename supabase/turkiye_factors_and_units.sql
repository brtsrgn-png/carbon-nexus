-- TÜRKİYE FAKTÖRLERİ, BİRİM SEÇİMİ VE KULLANICININ GİRDİĞİ FAKTÖR
-- factor_sources_and_entry_snapshot.sql uygulandıktan SONRA, Supabase SQL Editor'de tek
-- seferde çalıştırın. Tekrar çalıştırmak güvenlidir. Hiçbir satır silinmez, eski
-- kayıtların değeri değişmez.
--
-- Ne yapar?
--  1. Türkiye dışı faktörleri kapatır ve yeniden açılmalarını engeller.
--  2. Kaynak listesini Türkiye için kurar. Resmî değeri bulunan kaynakta bir ÖNERİ durur;
--     bulunmayanda değer boştur ve kullanıcı kendi faktörünü girer.
--  3. Her kaynak için seçilebilir birimleri ve çevrim oranlarını ekler.
--  4. Kayıtta kullanıcının girdiği faktörü, birimi, kaynağı ve yılı saklar; sonucu bunlarla hesaplar.

begin;

-- ============================================================
-- 1. Alanlar ve kurallar
-- ============================================================
alter table emission_factors alter column factor_value drop not null;
-- Birim ve 1 birimin kaç temel birim ettiği: [["kWh",1],["MWh",1000]].
-- Oran null ise birim seçilebilir, ama çevrim ve öneri yapılmaz.
alter table emission_factors add column if not exists unit_options jsonb;
-- Kapsam 3 kategorisi (TSRS 2, Ek A, 1-15).
alter table emission_factors add column if not exists scope3_category int;

update emission_factors set is_active = false where region is distinct from 'TR';

alter table emission_factors drop constraint if exists emission_factors_active_needs_source;
alter table emission_factors add constraint emission_factors_active_needs_source
  check (not is_active or (region = 'TR' and region is not null and (
    factor_value is null or (source_publication is not null and source_url is not null and year is not null))));

-- ============================================================
-- 2. Kaynaklar ve Türkiye önerileri (30.12.2026'da belgelerin kendisinden okundu)
-- ============================================================
--  * TÜİK, Greenhouse Gas Inventory of Türkiye 1990-2024 (Nisan 2026): emisyon faktörü Tablo 3.7,
--    2024 sütunu; net kalorifik değer Ek 3 "NCV of Fuels". Değerler yalnızca CO2'dir.
--      doğal gaz 34,54 TJ/milyon m3 x 55,89 t/TJ = 1,93044 kg/m3 (55,89: Ek 3, ülkeye özgü faktörler)
--      motorin   43,33 TJ/kt x 72,3 t/TJ x 0,845 kg/lt = 2,64718 kg/lt
--      benzin    44,80 TJ/kt x 69,3 t/TJ x 0,755 kg/lt = 2,34400 kg/lt
--      LPG       47,31 TJ/kt x 63,1 t/TJ = 2,98526 kg/kg
--      fuel oil  37,94 TJ/kt x 77,0 t/TJ = 2,92138 kg/kg
--  * Yoğunluk: EPDK 19/11/2026 tarihli ve 15056 sayılı Kurul Kararı, RG 20/11/2026-33436
--  * KIP: Florlu Sera Gazlarına İlişkin Yönetmelik, RG 15/10/2024-32693, Ek-1 ve Ek-4
--      R410A = %50 R32 (675) + %50 R125 (3500) = 2087,5
--      R407C = %23 R32 + %25 R125 + %52 R134a (1430) = 1773,85
insert into emission_factors
  (code, source_name, group_name, variant_name, unit, factor_value, unit_multiplier, factor_basis, year, region,
   scope_type, scope3_category, unit_options, source_publication, source_url, source_note, is_active)
select v.code, v.source_name, v.group_name, v.variant_name, v.unit, v.factor_value, 1, 'kg', v.year, 'TR',
       v.scope_type, v.category, u.options::jsonb, p.publication, p.url, v.note, true
from (values
  -- Kapsam 1
  ('tr-dogalgaz', 'Doğalgaz', null, null, 'm3', 1.93044::double precision, 2024, 'scope1', null::int, 'gaz', 'tuik',
   'Hesap: 34,54 TJ/milyon m3 x 55,89 tCO2/TJ. Yalnızca CO2. Faturadaki kWh üst ısıl değere göre olduğu için kWh birimine öneri verilmez.'),
  ('tr-dizel-arac', 'Dizel (Araç)', null, null, 'lt', 2.64718, 2024, 'scope1', null, 'motorin', 'tuik',
   'Hesap: 43,33 TJ/kt x 72,3 tCO2/TJ x 0,845 kg/lt (yoğunluk: EPDK 15056 sayılı Karar, RG 20/11/2026-33436). Yalnızca CO2.'),
  ('tr-benzin-arac', 'Benzin (Araç)', null, null, 'lt', 2.344, 2024, 'scope1', null, 'benzin', 'tuik',
   'Hesap: 44,80 TJ/kt x 69,3 tCO2/TJ x 0,755 kg/lt (yoğunluk: EPDK 15056 sayılı Karar, RG 20/11/2026-33436). Yalnızca CO2.'),
  ('tr-jenerator', 'Jeneratör Yakıt Tüketimi', null, null, 'lt', 2.64718, 2024, 'scope1', null, 'motorin', 'tuik',
   'Dizel jeneratör. Hesap: 43,33 TJ/kt x 72,3 tCO2/TJ x 0,845 kg/lt (yoğunluk: EPDK 15056 sayılı Karar, RG 20/11/2026-33436). Yalnızca CO2.'),
  ('tr-forklift-dizel', 'Forklift Yakıt Tüketimi (Dizel)', 'Forklift Yakıt Tüketimi', 'Dizel', 'lt', 2.64718, 2024, 'scope1', null, 'motorin', 'tuik',
   'Hesap: 43,33 TJ/kt x 72,3 tCO2/TJ x 0,845 kg/lt (yoğunluk: EPDK 15056 sayılı Karar, RG 20/11/2026-33436). Yalnızca CO2.'),
  ('tr-forklift-lpg', 'Forklift Yakıt Tüketimi (LPG)', 'Forklift Yakıt Tüketimi', 'LPG', 'kg', 2.98526, 2024, 'scope1', null, 'kutle-lt', 'tuik',
   'Hesap: 47,31 TJ/kt x 63,1 tCO2/TJ. Yalnızca CO2.'),
  ('tr-lpg', 'LPG (Isınma, Proses)', null, null, 'kg', 2.98526, 2024, 'scope1', null, 'kutle-lt', 'tuik',
   'Hesap: 47,31 TJ/kt x 63,1 tCO2/TJ. Yalnızca CO2.'),
  ('tr-fuel-oil', 'Fuel Oil', null, null, 'kg', 2.92138, 2024, 'scope1', null, 'kutle-lt', 'tuik',
   'Hesap: 37,94 TJ/kt x 77,0 tCO2/TJ. Yalnızca CO2.'),
  ('tr-yangin-co2', 'Yangın Tüpleri (CO2''li)', 'Yangın Tüpleri', 'CO2''li', 'kg', 1, 2024, 'scope1', null, 'kutle', 'kip',
   'CO2 için KIP 1. Boşalan ya da dolumu yapılan CO2 miktarı.'),
  ('tr-yangin-diger', 'Yangın Tüpleri (Diğer)', 'Yangın Tüpleri', 'Diğer', 'kg', null, null, 'scope1', null, 'kutle', null,
   'Faktör söndürme maddesine göre değişir; tüpün teknik belgesindeki değeri girin.'),
  ('tr-r410a', 'Soğutucu Gazlar (R410A)', 'Soğutucu Gazlar', 'R410A', 'kg', 2087.5, 2024, 'scope1', null, 'kutle', 'kip',
   'KIP, karışım hesabı: %50 R32 (675) + %50 R125 (3500). Yıl içinde kaçan ya da doldurulan gaz.'),
  ('tr-r32', 'Soğutucu Gazlar (R32)', 'Soğutucu Gazlar', 'R32', 'kg', 675, 2024, 'scope1', null, 'kutle', 'kip',
   'KIP, HFC-32. Yıl içinde kaçan ya da doldurulan gaz.'),
  ('tr-r134a', 'Soğutucu Gazlar (R134a)', 'Soğutucu Gazlar', 'R134a', 'kg', 1430, 2024, 'scope1', null, 'kutle', 'kip',
   'KIP, HFC-134a. Yıl içinde kaçan ya da doldurulan gaz.'),
  ('tr-r407c', 'Soğutucu Gazlar (R407C)', 'Soğutucu Gazlar', 'R407C', 'kg', 1773.85, 2024, 'scope1', null, 'kutle', 'kip',
   'KIP, karışım hesabı: %23 R32 (675) + %25 R125 (3500) + %52 R134a (1430). Yıl içinde kaçan ya da doldurulan gaz.'),

  -- Kapsam 2 (elektrik aşağıda, ETKB değerleri korunur)
  ('tr-buhar', 'Satın Alınan Buhar', null, null, 'ton', null, null, 'scope2', null, 'buhar', null,
   'Türkiye için yayımlanmış resmî değer bulunamadı. Buharı satan tesisin bildirdiği faktörü girin.'),
  ('tr-isitma', 'Satın Alınan Isıtma', null, null, 'kWh', null, null, 'scope2', null, 'enerji', null,
   'Türkiye için yayımlanmış resmî değer bulunamadı. Tedarikçinin bildirdiği faktörü girin.'),
  ('tr-sogutma', 'Satın Alınan Soğutma', null, null, 'kWh', null, null, 'scope2', null, 'enerji', null,
   'Türkiye için yayımlanmış resmî değer bulunamadı. Tedarikçinin bildirdiği faktörü girin.'),

  -- Kapsam 3: Türkiye için resmî değer bulunamadı, faktörü kullanıcı girer
  ('tr-su', 'Su Tüketimi', null, null, 'm3', null, null, 'scope3', 1, 'su', null, null),
  ('tr-satin-alinan', 'Satın Alınan Diğer Mal ve Hizmetler', null, null, 'kg', null, null, 'scope3', 1, 'genel', null, null),
  ('tr-sermaye-mallari', 'Sermaye Malları', null, null, 'kg', null, null, 'scope3', 2, 'genel', null, null),
  ('tr-yakit-enerji', 'Yakıt ve Enerjiyle İlgili Diğer Faaliyetler', null, null, 'kWh', null, null, 'scope3', 3, 'genel-enerji', null, null),
  ('tr-gelen-kargo', 'Gelen Kargolar', null, null, 'adet', null, null, 'scope3', 4, 'kargo', null, null),
  ('tr-atik-depolama', 'Giden Atıklar (Düzenli depolama)', 'Giden Atıklar', 'Düzenli depolama', 'kg', null, null, 'scope3', 5, 'kutle', null, null),
  ('tr-atik-yakma', 'Giden Atıklar (Yakma)', 'Giden Atıklar', 'Yakma', 'kg', null, null, 'scope3', 5, 'kutle', null, null),
  ('tr-atik-geri-donusum', 'Giden Atıklar (Geri dönüşüm)', 'Giden Atıklar', 'Geri dönüşüm', 'kg', null, null, 'scope3', 5, 'kutle', null, null),
  ('tr-ucak', 'Uçak Seyahatleri', null, null, 'yolcu-km', null, null, 'scope3', 6, 'yolcu', null, 'Yolcu-km = yolcu sayısı x km.'),
  ('tr-servis', 'Ulaşım Kaynaklı (Servisler)', null, null, 'km', null, null, 'scope3', 7, 'yolcu', null, 'Yolcu-km = yolcu sayısı x km.'),
  ('tr-kiralanan-yukari', 'Kiralanan Varlıklar (Kiracı)', null, null, 'kWh', null, null, 'scope3', 8, 'genel-enerji', null, null),
  ('tr-giden-kargo', 'Giden Kargolar', null, null, 'adet', null, null, 'scope3', 9, 'kargo', null, null),
  ('tr-urun-isleme', 'Satılan Ürünlerin İşlenmesi', null, null, 'kg', null, null, 'scope3', 10, 'genel', null, null),
  ('tr-urun-kullanim', 'Satılan Ürünlerin Kullanımı', null, null, 'kWh', null, null, 'scope3', 11, 'genel-enerji', null, null),
  ('tr-urun-omur-sonu', 'Satılan Ürünlerin Ömür Sonu', null, null, 'kg', null, null, 'scope3', 12, 'genel', null, null),
  ('tr-kiralanan-asagi', 'Kiralanan Varlıklar (Kiraya Veren)', null, null, 'kWh', null, null, 'scope3', 13, 'genel-enerji', null, null),
  ('tr-bayilikler', 'Bayilikler', null, null, 'kWh', null, null, 'scope3', 14, 'genel-enerji', null, null),
  ('tr-yatirimlar', 'Yatırımlar', null, null, 'TL', null, null, 'scope3', 15, 'tutar', null, null)
) as v(code, source_name, group_name, variant_name, unit, factor_value, year, scope_type, category, units, pub, note)
join (values
  ('gaz', '[["m3",1],["bin m3",1000],["kWh",null]]'),
  -- 1 kg motorin = 1/0,845 lt, 1 kg benzin = 1/0,755 lt
  ('motorin', '[["lt",1],["m3",1000],["kg",1.183431952662722],["ton",1183.431952662722]]'),
  ('benzin', '[["lt",1],["m3",1000],["kg",1.3245033112582782],["ton",1324.5033112582782]]'),
  ('kutle', '[["kg",1],["ton",1000]]'),
  ('kutle-lt', '[["kg",1],["ton",1000],["lt",null]]'),
  ('enerji', '[["kWh",1],["MWh",1000],["GJ",277.77777777777777]]'),
  ('buhar', '[["ton",null],["kWh",1],["MWh",1000],["GJ",277.77777777777777]]'),
  ('su', '[["m3",1],["lt",0.001]]'),
  ('genel', '[["kg",1],["ton",1000],["adet",null],["TL",null]]'),
  ('genel-enerji', '[["kWh",1],["MWh",1000],["kg",null],["lt",null],["m3",null],["adet",null],["TL",null]]'),
  ('kargo', '[["adet",null],["kg",1],["ton",1000],["ton-km",null],["km",null]]'),
  ('yolcu', '[["km",null],["yolcu-km",1]]'),
  ('tutar', '[["TL",1],["bin TL",1000]]')
) as u(key, options) on u.key = v.units
left join (values
  ('tuik', 'TÜİK, Türkiye Sera Gazı Envanteri 1990-2024 (Ulusal Envanter Belgesi, Nisan 2026)',
   'https://unfccc.int/sites/default/files/resource/TUR_NID_2026.pdf'),
  ('kip', 'Florlu Sera Gazlarına İlişkin Yönetmelik, RG 15/10/2024-32693',
   'https://webdosya.csb.gov.tr/db/ozonturkiye/icerikler/7.5.41038-ek-20241113132555.pdf')
) as p(key, publication, url) on p.key = v.pub
on conflict (code) do nothing;

update emission_factors set unit_options = '[["kWh",1],["MWh",1000]]'
where code in ('etkb-2022-elektrik-dagitim', 'etkb-2022-elektrik-iletim');

-- ============================================================
-- 3. Hesap: kullanıcının girdiği faktör ve birim
-- ============================================================
create or replace function public.apply_emission_factor()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  f emission_factors%rowtype;
  ratio double precision;
begin
  -- Hesabı etkileyen hiçbir şey değişmiyorsa eski kaydın değerine dokunma.
  if tg_op = 'UPDATE'
     and new.factor_id = old.factor_id
     and new.quantity = old.quantity
     and new.calculated_co2e = old.calculated_co2e
     and (new.factor_value, new.factor_unit, new.factor_basis, new.factor_unit_multiplier, new.factor_publication, new.factor_year)
         is not distinct from
         (old.factor_value, old.factor_unit, old.factor_basis, old.factor_unit_multiplier, old.factor_publication, old.factor_year) then
    return new;
  end if;

  select * into f from emission_factors where id = new.factor_id;
  if not found then
    raise exception 'Emisyon kaynağı bulunamadı.';
  end if;
  if not f.is_active then
    raise exception 'Bu emisyon kaynağı yeni kayda kapalı.';
  end if;
  if not (new.quantity > 0 and new.quantity < 'Infinity'::double precision) then
    raise exception 'Miktar sıfırdan büyük olmalıdır.';
  end if;

  if new.factor_value is null then
    -- Faktör gönderilmediyse kaynağın önerisi kullanılır.
    if f.factor_value is null then
      raise exception 'Bu kaynak için emisyon faktörü girilmelidir.';
    end if;
    new.factor_value := f.factor_value;
    new.factor_unit := f.unit;
    new.factor_unit_multiplier := f.unit_multiplier;
    new.factor_basis := f.factor_basis;
    new.factor_year := f.year;
    new.factor_publication := f.source_publication;
  else
    if not (new.factor_value >= 0 and new.factor_value < 'Infinity'::double precision) then
      raise exception 'Emisyon faktörü sıfırdan küçük olamaz.';
    end if;
    if new.factor_basis is null or new.factor_basis not in ('kg', 'ton') then
      raise exception 'Faktör kg CO2e ya da tCO2e cinsinden olmalıdır.';
    end if;
    new.factor_publication := btrim(coalesce(new.factor_publication, ''));
    if new.factor_publication = '' or length(new.factor_publication) > 300 then
      raise exception 'Faktörün kaynağı yazılmalıdır (en çok 300 karakter).';
    end if;
    if new.factor_year is null or new.factor_year not between 1990 and 2100 then
      raise exception 'Faktörün yılı geçersiz.';
    end if;
    if not exists (select 1 from jsonb_array_elements(f.unit_options) o where o->>0 = new.factor_unit) then
      raise exception 'Bu kaynak için birim geçersiz.';
    end if;
    -- Girilen faktör her zaman seçilen birim başınadır.
    new.factor_unit_multiplier := 1;
  end if;

  new.calculated_co2e := new.quantity * new.factor_unit_multiplier * new.factor_value
                         / case when new.factor_basis = 'ton' then 1 else 1000 end;
  new.scope_type := f.scope_type;
  new.factor_name := f.source_name;

  -- Resmî bağlantı yalnızca değer, yayın ve yıl öneriyle aynıysa yazılır.
  select (o->>1)::double precision into ratio
  from jsonb_array_elements(f.unit_options) o where o->>0 = new.factor_unit;
  if f.factor_value is not null
     and new.factor_publication = f.source_publication
     and new.factor_year = f.year
     and abs(new.factor_value * new.factor_unit_multiplier * case when new.factor_basis = 'ton' then 1000 else 1 end
             - ratio * f.factor_value * f.unit_multiplier * case when f.factor_basis = 'ton' then 1000 else 1 end)
         <= 1e-8 * abs(new.factor_value * case when new.factor_basis = 'ton' then 1000 else 1 end) then
    new.factor_region := f.region;
    new.factor_url := f.source_url;
  else
    new.factor_region := null;
    new.factor_url := null;
  end if;
  return new;
end;
$$;

commit;

-- Supabase API'sinin yeni sütunları hemen görmesi için.
notify pgrst, 'reload schema';
