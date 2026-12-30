import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sumByScope } from '../src/utils/emissionAggregations';
import { describeRange, filterByPeriod, listFactorSources, type ReportEntry } from '../src/utils/reportData';
import { buildEmissionReport, buildSkdmReport } from '../src/utils/pdfReports';

const entry = (values: Partial<ReportEntry>): ReportEntry => ({
    id: Math.random().toString(), quantity: 145000, calculated_co2e: 69.31, scope_type: 'scope2',
    period_year: 2026, period_month: 1, factor_name: 'Elektrik (Şebeke) - Dağıtım hattı', factor_unit: 'kWh',
    factor_value: 0.478, factor_unit_multiplier: 0.001, factor_basis: 'ton', factor_year: 2022, factor_region: 'TR',
    factor_publication: 'T.C. Enerji ve Tabii Kaynaklar Bakanlığı, Elektrik Emisyon Faktörleri Bilgi Formu',
    factor_url: 'https://enerji.gov.tr/', ...values,
});
const gas = entry({
    quantity: 8500, calculated_co2e: 16.40874, scope_type: 'scope1', period_month: 2, factor_name: 'Doğalgaz', factor_unit: 'm3',
    factor_value: 1.93044, factor_unit_multiplier: 1, factor_basis: 'kg', factor_year: 2024, factor_region: null, factor_url: null,
    factor_publication: 'Tedarikçi beyanı',
});
const old = entry({
    calculated_co2e: 5.72, quantity: 5200, scope_type: 'scope3', period_year: 2025, period_month: 12, factor_name: null, factor_unit: null,
    factor_value: null, factor_year: null, factor_publication: null, factor_url: null, emission_factors: { source_name: 'Giden Atıklar', unit: 'kg' },
});
const entries = [entry({}), gas, old];

const font = (name: string) => readFileSync(new URL(`../node_modules/@expo-google-fonts/inter/${name}`, import.meta.url)).toString('base64');
const fonts = { regular: font('400Regular/Inter_400Regular.ttf'), bold: font('700Bold/Inter_700Bold.ttf') };
const savePdf = (name: string, bytes: ArrayBuffer) => {
    const dir = process.env.PDF_OUTPUT_DIR; // Set to look at the generated files
    if (!dir) return;
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${name}`, Buffer.from(bytes));
};

describe('rapor verisi', () => {
    it('dönemi iki uç dahil süzer, yıl sınırını doğru geçer', () => {
        expect(filterByPeriod(entries, '', '')).toHaveLength(3);
        expect(filterByPeriod(entries, '2025-12', '2026-01')).toEqual([entries[0], old]);
        expect(filterByPeriod(entries, '2026-02', '')).toEqual([gas]);
        expect(filterByPeriod(entries, '', '2025-11')).toEqual([]);
    });
    it('kapsam toplamları süzülen kayıtların toplamıdır', () => {
        const totals = sumByScope(filterByPeriod(entries, '2026-01', '2026-12'));
        expect(totals.scope1).toBeCloseTo(16.40874, 10);
        expect(totals.scope2).toBeCloseTo(69.31, 10);
        expect(totals.scope3).toBe(0);
    });
    it('dönem aralığını yazar', () => {
        expect(describeRange('2025-12', '2026-02')).toBe('Ara 2025 - Şub 2026');
        expect(describeRange('2026-02', '2026-02')).toBe('Şub 2026');
        expect(describeRange('', '')).toBe('Tüm dönemler');
    });
    it('faktör kaynaklarını tekrarsız listeler, bilinmeyeni belirtir', () => {
        const rows = listFactorSources([...entries, entry({ period_month: 3 })]);
        expect(rows.map(r => [r.name, r.factor])).toEqual([
            ['Doğalgaz', '1,93044 kg CO2e/m3'], ['Elektrik (Şebeke) - Dağıtım hattı', '0,478 tCO2e/MWh'], ['Giden Atıklar', '-'],
        ]);
        expect(rows[0].source).toBe('Tedarikçi beyanı, 2024 (elle girildi)');
        expect(rows[1].source).toContain('2022 (TR)');
        expect(rows[2].source).toBe('Kaynak belirtilmemiş');
    });
});

describe('PDF', () => {
    const company = { name: 'İğdeşan Çelik Yapı A.Ş.', sector: 'Üretim, ığüşöç' };
    it('uzun raporu sayfalara böler', () => {
        const many = Array.from({ length: 60 }, (_, i) => entry({ period_year: 2022 + Math.floor(i / 12), period_month: i % 12 + 1 }));
        const doc = buildEmissionReport({ company, entries: [...many, gas, old], from: '', to: '', date: new Date(2026, 11, 29) }, fonts);
        expect(doc.getNumberOfPages()).toBeGreaterThan(1);
        savePdf('emisyon.pdf', doc.output('arraybuffer'));
    });
    it('SKDM raporunu üretir', () => {
        const doc = buildSkdmReport(company.name, [{
            period_start: '2026-01-01', period_end: '2026-03-31', product_name: 'Çelik boru', cn_code: '7306',
            production_quantity: 120, total_emissions: 86.73, embedded_emissions: 0.72275,
        }], new Date(2026, 11, 29), fonts);
        expect(doc.getNumberOfPages()).toBe(1);
        savePdf('skdm.pdf', doc.output('arraybuffer'));
    });
});
