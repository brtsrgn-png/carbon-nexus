// Shared grouping helpers for emission_entries, used by Dashboard and Reports
// so both screens define "scope total", "monthly total" and "source total" the same way.

export interface AggregatableEntry {
    calculated_co2e: number;
    scope_type: 'scope1' | 'scope2' | 'scope3';
    period_year?: number | null;
    period_month?: number | null;
    emission_factors?: { source_name?: string } | null;
}

export const sumByScope = (entries: AggregatableEntry[]) => {
    const totals: Record<'scope1' | 'scope2' | 'scope3', number> = { scope1: 0, scope2: 0, scope3: 0 };
    entries.forEach((e) => {
        if (totals[e.scope_type] !== undefined) {
            totals[e.scope_type] += e.calculated_co2e;
        }
    });
    return totals;
};

export const sumByPeriod = (entries: AggregatableEntry[]) => {
    const totals: Record<string, number> = {};
    entries.forEach((e) => {
        if (!e.period_year || !e.period_month) return;
        const key = `${e.period_year}-${String(e.period_month).padStart(2, '0')}`;
        totals[key] = (totals[key] || 0) + e.calculated_co2e;
    });
    return Object.entries(totals)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([period, total]) => ({ period, total }));
};

const monthKey = (index: number) => `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
const monthIndex = (period: string) => Number(period.slice(0, 4)) * 12 + Number(period.slice(5)) - 1;

/**
 * Every month in order, including the ones without entries (total: null, which is not the same as zero emission).
 * `months` counts back from the current month; 'all' runs from the first to the last recorded month.
 */
export const monthlyTrend = (entries: AggregatableEntry[], months: number | 'all', now = new Date()) => {
    const recorded = sumByPeriod(entries);
    if (recorded.length === 0) return [];
    const totals = new Map(recorded.map(({ period, total }) => [period, total]));
    const current = now.getFullYear() * 12 + now.getMonth();
    const first = months === 'all' ? monthIndex(recorded[0].period) : current - months + 1;
    const last = months === 'all' ? monthIndex(recorded[recorded.length - 1].period) : current;
    return Array.from({ length: last - first + 1 }, (_, i) => {
        const period = monthKey(first + i);
        return { period, total: totals.get(period) ?? null };
    });
};

export const sumBySource = (entries: AggregatableEntry[], topN = 8) => {
    const totals: Record<string, number> = {};
    entries.forEach((e) => {
        const name = e.emission_factors?.source_name || 'Bilinmeyen';
        totals[name] = (totals[name] || 0) + e.calculated_co2e;
    });
    return Object.entries(totals)
        .sort(([, a], [, b]) => b - a)
        .slice(0, topN)
        .map(([source, total]) => ({ source, total }));
};
