import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { calculateCo2, convertQuantity, describeFactor, isSameActivity, isUsableSource, suggestFactor, type EmissionFactor } from '../src/utils/calculations';
import { getUserDisplay } from '../src/utils/userDisplay';

const factor = (values: Partial<EmissionFactor>): EmissionFactor => ({
    id: 1, source_name: 'Doğalgaz', unit: 'm3', factor_value: 2, unit_multiplier: 1, factor_basis: 'kg',
    year: 2026, region: 'TR', scope_type: 'scope1', group_name: null, variant_name: null,
    source_publication: 'Yayın', is_active: true, unit_options: [['m3', 1], ['bin m3', 1000], ['kWh', null]], ...values,
});

describe('calculateCo2', () => {
    // Expected values worked out by hand from the published factors.
    it('elektrik: 145.000 kWh = 145 MWh x 0,478 = 69,31 t', () => {
        expect(calculateCo2(145_000, { factor_value: 0.478, unit_multiplier: 0.001, factor_basis: 'ton' })).toBeCloseTo(69.31, 10);
    });
    it('doğal gaz: 8.500 m3 x 1,93044 kg = 16,40874 t', () => {
        expect(calculateCo2(8_500, { factor_value: 1.93044, unit_multiplier: 1, factor_basis: 'kg' })).toBeCloseTo(16.40874, 10);
    });
    it('dizel: 620 lt x 2,64718 kg = 1,6412516 t', () => {
        expect(calculateCo2(620, { factor_value: 2.64718, unit_multiplier: 1, factor_basis: 'kg' })).toBeCloseTo(1.6412516, 10);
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
    it('kapalı ya da birimi olmayan kaynağı eler', () => {
        expect(isUsableSource(factor({}))).toBe(true);
        expect(isUsableSource(factor({ factor_value: null }))).toBe(true);
        expect(isUsableSource(factor({ is_active: false }))).toBe(false);
        expect(isUsableSource(factor({ unit_options: undefined }))).toBe(false);
    });
});

describe('birim ve öneri', () => {
    const grid = factor({ unit: 'kWh', factor_value: 0.478, unit_multiplier: 0.001, factor_basis: 'ton', unit_options: [['kWh', 1], ['MWh', 1000]] });
    it('öneriyi seçilen birime çevirir', () => {
        expect(suggestFactor(grid, 'kWh')).toEqual({ value: 0.478, basis: 'kg' });
        expect(suggestFactor(grid, 'MWh')).toEqual({ value: 0.478, basis: 'ton' });
        expect(suggestFactor(factor({ factor_value: 1.93044 }), 'bin m3')).toEqual({ value: 1930.44, basis: 'kg' });
    });
    it('oranı ya da kaynağı olmayan birime öneri vermez', () => {
        expect(suggestFactor(factor({}), 'kWh')).toBeNull();
        expect(suggestFactor(factor({ factor_value: null }), 'm3')).toBeNull();
        expect(suggestFactor(factor({ source_publication: null }), 'm3')).toBeNull();
    });
    it('miktarı çevirir, sonuç birimden etkilenmez', () => {
        expect(convertQuantity(145_000, 'kWh', 'MWh', grid.unit_options!)).toBe(145);
        expect(convertQuantity(5, 'm3', 'kWh', factor({}).unit_options!)).toBeNull();
        const total = (quantity: number, unit: string) => {
            const { value, basis } = suggestFactor(grid, unit)!;
            return calculateCo2(quantity, { factor_value: value, factor_basis: basis });
        };
        expect(total(145_000, 'kWh')).toBeCloseTo(69.31, 10);
        expect(total(145, 'MWh')).toBeCloseTo(69.31, 10);
    });
    it('Türkiye önerileri yayımlanan değerlerin çarpımıdır', () => {
        const sql = readFileSync(new URL('../supabase/turkiye_factors_and_units.sql', import.meta.url), 'utf8');
        const stored = (code: string) => Number(sql.match(new RegExp(`'${code}'.*?, (\\d+(?:\\.\\d+)?)(?:::double precision)?, 2024`))![1]);
        expect(stored('tr-dogalgaz')).toBeCloseTo(34.54 * 55.89 / 1000, 5);
        for (const code of ['tr-dizel-arac', 'tr-jenerator', 'tr-forklift-dizel']) expect(stored(code)).toBeCloseTo(43.33 * 72.3 * 0.845 / 1000, 5);
        expect(stored('tr-benzin-arac')).toBeCloseTo(44.80 * 69.3 * 0.755 / 1000, 5);
        for (const code of ['tr-lpg', 'tr-forklift-lpg']) expect(stored(code)).toBeCloseTo(47.31 * 63.1 / 1000, 5);
        expect(stored('tr-fuel-oil')).toBeCloseTo(37.94 * 77 / 1000, 5);
        expect(stored('tr-r410a')).toBe(0.5 * 675 + 0.5 * 3500);
        expect(stored('tr-r407c')).toBeCloseTo(0.23 * 675 + 0.25 * 3500 + 0.52 * 1430, 8);
    });
});

describe('kullanıcı adı ve baş harfler', () => {
    it('ad ve soyadın ilk harflerini Türkçe büyük harfle verir', () => {
        expect(getUserDisplay('Bartu Sergin', 'x@y.z')).toEqual({ name: 'Bartu Sergin', initials: 'BS' });
        expect(getUserDisplay('ipek su  ılgaz')).toMatchObject({ initials: 'İI' });
        expect(getUserDisplay(null, 'deneme@ornek.com')).toEqual({ name: 'deneme', initials: 'DE' });
        expect(getUserDisplay(' ', null).initials).toBe('KU');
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
