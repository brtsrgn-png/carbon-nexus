-- REMAINING STEP from scope_and_period_updates.sql
-- Run this whole file in ONE go in the Supabase SQL Editor.
--
-- Before we can enforce "one row per company+factor+month", merge any pre-existing
-- duplicates (these came from the old pure-insert flow, before monthly upsert existed).
-- Their quantity/calculated_co2e are summed into the most recent row so no historical
-- data is lost, then the extra rows are dropped.
--
-- NOTE: this is written as ONE statement (an UPDATE chained as a data-modifying CTE,
-- finishing with a DELETE) because a WITH clause's temporary results only exist for
-- the single statement that follows it — splitting this into two statements makes
-- the later one fail with "relation \"merged\" does not exist".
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

-- Now the uniqueness constraint can be created (run separately, or right after the above).
alter table emission_entries
  add constraint emission_entries_period_unique unique (company_id, factor_id, period_year, period_month);
