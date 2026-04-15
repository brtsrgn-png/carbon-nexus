// Basic Carbon Calculation Logic
// Formula: Activity Data * Emission Factor = tCO2e

export const calculateCo2 = (quantity: number, factorValue: number): number => {
    if (quantity < 0 || factorValue < 0) return 0;
    // Result is in tonnes of CO2e
    // If factor is kgCO2e/unit, divide by 1000
    // But generally factors in databases are stored normalized.
    // For this simplified demo, we assume the output of multiplication is the direct tCO2e 
    // OR we need to know the unit of the factor.

    // Let's assume standard: Factor is 'kg CO2e per unit'
    // So we divide by 1000 to get Tonnes.

    // Example: 1000 kWh * 0.44 kg/kWh = 440 kg = 0.44 tonnes

    return (quantity * factorValue) / 1000;
};
