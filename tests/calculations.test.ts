import { describe, expect, it } from 'vitest';
import { calculateCo2, describeFactor, isSameActivity, isUsableFactor, type EmissionFactor } from '../src/utils/calculations';

const factor = (values: Partial<EmissionFactor>): EmissionFactor => ({
    id: 1, source_name: 'Doğalgaz', unit: 'm3', factor_value: 2, unit_multiplier: 1, factor_basis: 'kg',
    year: 2026, region: 'UK', scope_type: 'scope1', group_name: null, variant_name: null,
    source_publication: 'Yayın', is_active: true, ...values,
});

describe('calculateCo2', () => {
    // Expected values worked out by hand from the published factors.
    it('elektrik: 145.000 kWh = 145 MWh x 0,478 = 69,31 t', () => {
        expect(calculateCo2(145_000, { factor_value: 0.478, unit_multiplier: 0.001, factor_basis: 'ton' })).toBeCloseTo(69.31, 10);
    });
    it('doğal gaz: 8.500 m3 x 2,04987 kg = 17,423895 t', () => {
        expect(calculateCo2(8_500, { factor_value: 2.04987, unit_multiplier: 1, factor_basis: 'kg' })).toBeCloseTo(17.423895, 10);
    });
    it('dizel: 620 lt x 2,66155 kg = 1,650161 t', () => {
        expect(calculateCo2(620, { factor_value: 2.66155, unit_multiplier: 1, factor_basis: 'kg' })).toBeCloseTo(1.650161, 10);
    });
    it('ton başına yayımlanan atık faktörü kg girişle çalışır: 5.200 kg = 2,707017 t', () => {
        expect(calculateCo2(5_200, { factor_value: 520.58023, unit_multiplier: 0.001, factor_basis: 'kg' })).toBeCloseTo(2.707017196, 8);
    });
    it('geçersiz miktarda 0 döner', () => {
        for (const quantity of [-1, NaN, Infinity]) expect(calculateCo2(quantity, factor({}))).toBe(0);
    });
});

describe('faktör bilgisi', () => {
    it('faktörü yayımlandığı birimle yazar', () => {
        expect(describeFactor(factor({ unit: 'kWh', factor_value: 0.478, unit_multiplier: 0.001, factor_basis: 'ton' }))).toBe('0,478 tCO2e/MWh');
        expect(describeFactor(factor({ unit: 'kg', factor_value: 520.58023, unit_multiplier: 0.001 }))).toBe('520,58023 kg CO2e/ton');
        expect(describeFactor(factor({ factor_value: 2.04987 }))).toBe('2,04987 kg CO2e/m3');
    });
    it('kaynağı, yılı ya da onayı olmayan faktörü eler', () => {
        expect(isUsableFactor(factor({}))).toBe(true);
        expect(isUsableFactor(factor({ is_active: false }))).toBe(false);
        expect(isUsableFactor(factor({ source_publication: null }))).toBe(false);
        expect(isUsableFactor(factor({ year: null }))).toBe(false);
    });
});

describe('isSameActivity', () => {
    const retired = (values: Partial<EmissionFactor>) => factor({ id: 9, is_active: false, ...values });
    it('eski faktörle girilmiş aynı kaynağı yakalar', () => {
        expect(isSameActivity(retired({}), factor({}))).toBe(true);
        expect(isSameActivity(retired({ source_name: 'Elektrik (Şebeke)' }), factor({ group_name: 'Elektrik (Şebeke)', variant_name: 'Dağıtım hattı' }))).toBe(true);
        expect(isSameActivity(retired({ group_name: 'Soğutucu Gazlar', variant_name: 'R407c' }), factor({ group_name: 'Soğutucu Gazlar', variant_name: 'R407C' }))).toBe(true);
    });
    it('farklı kaynak ve türleri ayrı tutar', () => {
        expect(isSameActivity(retired({}), factor({ source_name: 'Dizel (Araç)' }))).toBe(false);
        expect(isSameActivity(retired({ group_name: 'Soğutucu Gazlar', variant_name: 'R32' }), factor({ group_name: 'Soğutucu Gazlar', variant_name: 'R410A' }))).toBe(false);
        expect(isSameActivity(factor({ id: 5, group_name: 'Giden Atıklar', variant_name: 'Yakma' }), factor({ group_name: 'Giden Atıklar', variant_name: 'Düzenli depolama' }))).toBe(false);
    });
});
