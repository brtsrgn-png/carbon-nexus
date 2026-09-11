-- SCOPE & PERIOD UPDATES
-- Run this AFTER schema.sql / seed.sql have already been applied.
-- Adds: monthly period tracking on emission_entries, explicit unit-conversion
-- fields + grouped variants (tür seçimi) on emission_factors, and the new
-- emission sources requested in "carbon nexus notes.docx".

-- ============================================================
-- 1. emission_factors: explicit unit conversion + variant grouping
-- ============================================================
alter table emission_factors add column if not exists unit_multiplier double precision not null default 1;
alter table emission_factors add column if not exists factor_basis text not null default 'kg' check (factor_basis in ('kg', 'ton'));
alter table emission_factors add column if not exists group_name text;
alter table emission_factors add column if not exists variant_name text;

-- Electricity factor is authored as tCO2e/MWh; entered quantity is in kWh,
-- so we convert kWh -> MWh explicitly (unit_multiplier) before multiplying.
update emission_factors
set unit_multiplier = 0.001, factor_basis = 'ton'
where source_name = 'Elektrik (Şebeke)';

-- ============================================================
-- 2. Kapsam 3: "Kağıt Atığı" -> "Giden Atıklar" (toplam atık üzerinden)
-- ============================================================
update emission_factors set source_name = 'Giden Atıklar' where source_name = 'Kağıt Atığı';

-- ============================================================
-- 3. Yeni kaynaklar
-- ============================================================

-- Kapsam 3 additions
insert into emission_factors (source_name, unit, factor_value, year, region, scope_type) values
('Ulaşım Kaynaklı (Servisler)', 'km', 0.1, 2024, 'TR', 'scope3'),
('Giden Kargolar', 'adet', 1.0, 2024, 'TR', 'scope3'),
('Gelen Kargolar', 'adet', 1.0, 2024, 'TR', 'scope3'),
('Uçak Seyahatleri', 'km', 0.15, 2024, 'TR', 'scope3');

-- Kapsam 2 addition
insert into emission_factors (source_name, unit, factor_value, year, region, scope_type, unit_multiplier, factor_basis) values
('Satın Alınan Buhar', 'ton', 0.2, 2024, 'TR', 'scope2', 1, 'ton');

-- Kapsam 1 additions (single-variant)
insert into emission_factors (source_name, unit, factor_value, year, region, scope_type) values
('Yangın Tüpleri', 'kg', 1.0, 2024, 'TR', 'scope1'),
('Jeneratör Yakıt Tüketimi', 'lt', 2.68, 2024, 'TR', 'scope1');

-- Kapsam 1: Soğutucu Gazlar (tür seçimi - gaz cinsi)
-- NOTE: factor_value'lar yer tutucu IPCC AR5 100-yıl GWP (kg CO2e/kg gaz) değerleridir.
-- Üretime almadan önce güncel/resmi GWP tablosuyla teyit edilmelidir.
insert into emission_factors (source_name, unit, factor_value, year, region, scope_type, group_name, variant_name) values
('Soğutucu Gazlar (R410A)', 'kg', 2088, 2024, 'TR', 'scope1', 'Soğutucu Gazlar', 'R410A'),
('Soğutucu Gazlar (R32)', 'kg', 675, 2024, 'TR', 'scope1', 'Soğutucu Gazlar', 'R32'),
('Soğutucu Gazlar (R134a)', 'kg', 1430, 2024, 'TR', 'scope1', 'Soğutucu Gazlar', 'R134a'),
('Soğutucu Gazlar (R407c)', 'kg', 1774, 2024, 'TR', 'scope1', 'Soğutucu Gazlar', 'R407c');

-- Kapsam 1: Forklift Yakıt Tüketimi (tür seçimi - yakıt cinsi)
insert into emission_factors (source_name, unit, factor_value, year, region, scope_type, group_name, variant_name) values
('Forklift Yakıt Tüketimi (Dizel)', 'lt', 2.68, 2024, 'TR', 'scope1', 'Forklift Yakıt Tüketimi', 'Dizel'),
('Forklift Yakıt Tüketimi (LPG)', 'kg', 2.98, 2024, 'TR', 'scope1', 'Forklift Yakıt Tüketimi', 'LPG');

-- ============================================================
-- 4. emission_entries: monthly period tracking (madde 1)
-- ============================================================
alter table emission_entries add column if not exists period_year int;
alter table emission_entries add column if not exists period_month int check (period_month between 1 and 12);

update emission_entries
set period_year = extract(year from entry_date)::int,
    period_month = extract(month from entry_date)::int
where period_year is null;

alter table emission_entries alter column period_year set not null;
alter table emission_entries alter column period_month set not null;

-- Before we can enforce "one row per company+factor+month", merge any pre-existing
-- duplicates (these came from the old pure-insert flow, before monthly upsert existed).
-- Their quantity/calculated_co2e are summed into the most recent row so no historical
-- data is lost, then the extra rows are dropped.
-- NOTE: this is written as ONE statement (an UPDATE chained as a data-modifying CTE,
-- finishing with a DELETE) because a WITH clause's temporary results only exist for
-- the single statement that follows it — splitting this into two statements (as an
-- earlier version of this file did) makes the later one fail with
-- "relation \"merged\" does not exist". Select/run this whole block in one go.
with dupe_groups as (
    select company_id, factor_id, period_year, period_month
    from emission_entries
    group by company_id, factor_id, period_year, period_month
    having count(*) > 1
),
merged as (
    select
        e.company_id, e.factor_id, e.period_year, e.period_month,
        sum(e.quantity) as total_quantity,
        sum(e.calculated_co2e) as total_co2e,
        (array_agg(e.id order by e.entry_date desc, e.id desc))[1] as keep_id
    from emission_entries e
    join dupe_groups g using (company_id, factor_id, period_year, period_month)
    group by e.company_id, e.factor_id, e.period_year, e.period_month
),
updated as (
    update emission_entries e
    set quantity = m.total_quantity,
        calculated_co2e = m.total_co2e
    from merged m
    where e.id = m.keep_id
    returning e.id
)
delete from emission_entries e
using merged m
where e.company_id = m.company_id
  and e.factor_id = m.factor_id
  and e.period_year = m.period_year
  and e.period_month = m.period_month
  and e.id <> m.keep_id;

alter table emission_entries
  add constraint emission_entries_period_unique unique (company_id, factor_id, period_year, period_month);
