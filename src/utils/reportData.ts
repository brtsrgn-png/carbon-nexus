import type { AggregatableEntry } from './emissionAggregations';
import { describeFactor } from './calculations';

export interface ReportEntry extends AggregatableEntry {
    id: string;
    quantity: number;
    period_year: number;
    period_month: number;
    factor_name?: string | null;
    factor_unit?: string | null;
    factor_value?: number | null;
    factor_unit_multiplier?: number | null;
    factor_basis?: 'kg' | 'ton' | null;
    factor_year?: number | null;
    factor_region?: string | null;
    factor_publication?: string | null;
    factor_url?: string | null;
    emission_factors?: { source_name?: string; unit?: string } | null;
}

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

/** "2026-03" -> "Mar 2026" */
export const formatPeriodLabel = (period: string) => {
    const [year, month] = period.split('-');
    return `${MONTHS[Number(month) - 1]} ${year}`;
};

export const entryPeriod = (entry: Pick<ReportEntry, 'period_year' | 'period_month'>) =>
    `${entry.period_year}-${String(entry.period_month).padStart(2, '0')}`;

/** Both ends are inclusive "YYYY-MM" strings; an empty string means no limit. */
export const filterByPeriod = <T extends Pick<ReportEntry, 'period_year' | 'period_month'>>(
    entries: T[], from: string, to: string,
): T[] => entries.filter((entry) => {
    const period = entryPeriod(entry);
    return (!from || period >= from) && (!to || period <= to);
});

export const describeRange = (from: string, to: string) => {
    if (from && to) return from === to ? formatPeriodLabel(from) : `${formatPeriodLabel(from)} - ${formatPeriodLabel(to)}`;
    if (from) return `${formatPeriodLabel(from)} ve sonrası`;
    if (to) return `${formatPeriodLabel(to)} ve öncesi`;
    return 'Tüm dönemler';
};

export const SCOPE_LABELS = { scope1: 'Kapsam 1', scope2: 'Kapsam 2', scope3: 'Kapsam 3' } as const;

export const formatNumber = (value: number, digits = 2) =>
    value.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Quantities keep their small decimals, e.g. 0,0125 ton. */
export const formatQuantity = (value: number) => value.toLocaleString('tr-TR', { maximumFractionDigits: 6 });

export const entryName = (entry: ReportEntry) => entry.factor_name ?? entry.emission_factors?.source_name ?? '-';
export const entryUnit = (entry: ReportEntry) => entry.factor_unit ?? entry.emission_factors?.unit ?? '';

/** Entries saved before factor sources were recorded have no publication. */
export const hasFactorSource = (entry: ReportEntry) => !!entry.factor_publication && !!entry.factor_year;

export interface FactorSourceRow {
    name: string;
    factor: string;
    source: string;
    url: string | null;
}

/** Distinct factors used by the entries, for the "Faktör kaynakları" list. */
export const listFactorSources = (entries: ReportEntry[]): FactorSourceRow[] => {
    const rows = new Map<string, FactorSourceRow>();
    entries.forEach((entry) => {
        const sourced = hasFactorSource(entry) && entry.factor_value != null;
        const row: FactorSourceRow = {
            name: entryName(entry),
            factor: sourced ? describeFactor({
                factor_value: entry.factor_value!,
                unit_multiplier: entry.factor_unit_multiplier,
                factor_basis: entry.factor_basis,
                unit: entryUnit(entry),
            }) : '-',
            source: sourced
                ? `${entry.factor_publication}, ${entry.factor_year} (${entry.factor_region ?? 'elle girildi'})`
                : 'Kaynak belirtilmemiş',
            url: sourced ? entry.factor_url ?? null : null,
        };
        rows.set([row.name, row.factor, row.source].join('|'), row);
    });
    return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
};

export const SKDM_DRAFT_NOTE = 'Taslak hesap: Şirketin tüm dönemlerdeki toplam emisyonu, ürünlere paylaştırılmadan her satıra ayrı ayrı yazılır. Birden fazla ürün ya da dönem varsa sonuçlar olduğundan yüksek çıkar. Resmî SKDM bildirimi için kullanılamaz.';
