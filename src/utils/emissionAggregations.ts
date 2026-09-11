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
