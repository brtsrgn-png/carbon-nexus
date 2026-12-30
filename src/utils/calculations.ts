// Carbon Calculation Logic
// Formula: Activity Data * Emission Factor = tCO2e
// The database trigger apply_emission_factor() repeats this formula on save;
// tests/migration.test.ts checks that both give the same result.

export interface EmissionFactorLike {
    factor_value: number;
    unit_multiplier?: number | null;
    factor_basis?: 'kg' | 'ton' | null;
}

/** [unit, how many base units it equals]; null means selectable, but no conversion or suggestion. */
export type UnitOption = [unit: string, ratio: number | null];

/** A selectable emission source. Its factor_value is only a suggestion, null when no Turkish value is published. */
export interface EmissionFactor extends Omit<EmissionFactorLike, 'factor_value'> {
    id: number;
    factor_value: number | null;
    source_name: string;
    unit: string;
    year: number | null;
    region: string | null;
    scope_type: 'scope1' | 'scope2' | 'scope3';
    group_name: string | null;
    variant_name: string | null;
    source_publication?: string | null;
    source_url?: string | null;
    source_note?: string | null;
    is_active?: boolean;
    unit_options?: UnitOption[] | null;
    scope3_category?: number | null;
}

export const calculateCo2 = (quantity: number, factor: EmissionFactorLike): number => {
    if (!Number.isFinite(quantity) || quantity < 0 || factor.factor_value < 0) return 0;

    // 1. Convert the entered quantity into the unit the factor was authored against
    // (e.g. kWh -> MWh for electricity, unit_multiplier = 0.001).
    const converted = quantity * (factor.unit_multiplier ?? 1);

    // 2. Multiply by the factor.
    const co2 = converted * factor.factor_value;

    // 3. factor_basis tells us whether factor_value already yields tonnes,
    // or needs a kg -> tonne conversion.
    return factor.factor_basis === 'ton' ? co2 : co2 / 1000;
};

/** Sources open for new entries; unit_options arrives with turkiye_factors_and_units.sql. */
export const isUsableSource = (source: EmissionFactor): boolean =>
    source.is_active === true && !!source.unit_options?.length;

const trim = (value: number) => Number(value.toPrecision(10)); // Drops floating point noise

/** Published factor per selected unit, or null when there is none for that unit. */
export const suggestFactor = (source: EmissionFactor, unit: string): { value: number; basis: 'kg' | 'ton' } | null => {
    const ratio = source.unit_options?.find(([name]) => name === unit)?.[1];
    if (source.factor_value === null || !source.source_publication || !source.year || ratio == null) return null;
    const inTons = source.factor_basis === 'ton';
    const kg = ratio * (source.unit_multiplier ?? 1) * source.factor_value * (inTons ? 1000 : 1);
    return inTons && kg >= 100 ? { value: trim(kg / 1000), basis: 'ton' } : { value: trim(kg), basis: 'kg' };
};

/** Same quantity in another unit, or null when the units cannot be converted. */
export const convertQuantity = (quantity: number, from: string, to: string, options: UnitOption[]): number | null => {
    const ratio = (unit: string) => options.find(([name]) => name === unit)?.[1];
    const [fromRatio, toRatio] = [ratio(from), ratio(to)];
    return fromRatio && toRatio ? trim(quantity * fromRatio / toRatio) : null;
};

/** Factor in the unit it was published in, e.g. "0,478 tCO2e/MWh". */
export const describeFactor = (factor: EmissionFactorLike & { unit: string }): string => {
    const value = factor.factor_value.toLocaleString('tr-TR', { maximumFractionDigits: 6 });
    const result = factor.factor_basis === 'ton' ? 'tCO2e' : 'kg CO2e';
    const scaledUnits: Record<string, string> = { kWh: 'MWh', kg: 'ton' };
    const unit = factor.unit_multiplier === 0.001 ? (scaledUnits[factor.unit] ?? `1000 ${factor.unit}`) : factor.unit;
    return `${value} ${result}/${unit}`;
};

type FactorIdentity = Pick<EmissionFactor, 'id' | 'source_name' | 'group_name' | 'variant_name' | 'is_active'>;

/**
 * Would keeping both entries in the same month count the same consumption twice?
 * True for the same factor, and for a retired factor of the same source (old "Doğalgaz"
 * next to the new sourced "Doğalgaz"). Different variants, such as R32 and R410A, are separate.
 */
export const isSameActivity = (existing: FactorIdentity, selected: FactorIdentity): boolean => {
    if (existing.id === selected.id) return true;
    if (existing.is_active) return false;
    const family = (f: FactorIdentity) => f.group_name ?? f.source_name;
    if (family(existing) !== family(selected)) return false;
    if (!existing.variant_name || !selected.variant_name) return true;
    return existing.variant_name.toLowerCase() === selected.variant_name.toLowerCase();
};
