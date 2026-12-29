// Carbon Calculation Logic
// Formula: Activity Data * Emission Factor = tCO2e
// The database trigger apply_emission_factor() repeats this formula on save;
// tests/migration.test.ts checks that both give the same result.

export interface EmissionFactorLike {
    factor_value: number;
    unit_multiplier?: number | null;
    factor_basis?: 'kg' | 'ton' | null;
}

export interface EmissionFactor extends EmissionFactorLike {
    id: number;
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

/** A factor may be used for new entries only when its published source is known. */
export const isUsableFactor = (factor: EmissionFactor): boolean =>
    factor.is_active === true && !!factor.source_publication && !!factor.year;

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
