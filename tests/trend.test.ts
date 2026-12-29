import { describe, expect, it } from 'vitest';
import { monthlyTrend, type AggregatableEntry } from '../src/utils/emissionAggregations';

const entry = (period_year: number, period_month: number, calculated_co2e: number): AggregatableEntry =>
    ({ period_year, period_month, calculated_co2e, scope_type: 'scope1' });
const now = new Date(2026, 1, 15); // February 2026

describe('monthlyTrend', () => {
    const entries = [entry(2026, 2, 5), entry(2025, 12, 2), entry(2025, 12, 3), entry(2025, 2, 40), entry(2026, 3, 9)];

    it('counts back from the current month across the year change and adds up each month', () => {
        expect(monthlyTrend(entries, 6, now)).toEqual([
            { period: '2025-09', total: null }, { period: '2025-10', total: null }, { period: '2025-11', total: null },
            { period: '2025-12', total: 5 }, { period: '2026-01', total: null }, { period: '2026-02', total: 5 },
        ]);
    });

    it('covers exactly 12 months, leaving out the same month of last year and future months', () => {
        const trend = monthlyTrend(entries, 12, now);
        expect(trend.map((m) => m.period).filter((_, i) => i === 0 || i === 11)).toEqual(['2025-03', '2026-02']);
        expect(trend.reduce((sum, m) => sum + (m.total ?? 0), 0)).toBe(10);
    });

    it('covers every recorded month for "all", so the bars add up to the overall total', () => {
        const trend = monthlyTrend(entries, 'all', now);
        expect(trend).toHaveLength(14);
        expect(trend.reduce((sum, m) => sum + (m.total ?? 0), 0)).toBe(59);
    });

    it('returns nothing without entries', () => expect(monthlyTrend([], 12, now)).toEqual([]));
});
