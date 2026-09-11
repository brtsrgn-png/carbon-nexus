// Carbon Calculation Logic
// Formula: Activity Data * Emission Factor = tCO2e

export interface EmissionFactorLike {
    factor_value: number;
    unit_multiplier?: number | null;
    factor_basis?: 'kg' | 'ton' | null;
}

export const calculateCo2 = (quantity: number, factor: EmissionFactorLike): number => {
    if (quantity < 0 || factor.factor_value < 0) return 0;

    // 1. Convert the entered quantity into the unit the factor was authored against
    // (e.g. kWh -> MWh for electricity, unit_multiplier = 0.001).
    const converted = quantity * (factor.unit_multiplier ?? 1);

    // 2. Multiply by the factor.
    const co2 = converted * factor.factor_value;

    // 3. factor_basis tells us whether factor_value already yields tonnes,
    // or needs a kg -> tonne conversion.
    return factor.factor_basis === 'ton' ? co2 : co2 / 1000;
};
