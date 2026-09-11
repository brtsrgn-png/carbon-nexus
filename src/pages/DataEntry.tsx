import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useCompanies } from '../hooks/useCompanies';
import { calculateCo2 } from '../utils/calculations';
import { Save, Factory, Zap, Truck, AlertCircle, ArrowRight } from 'lucide-react';

export default function DataEntry() {
    const { user } = useAuth();
    const { companies, loading: companiesLoading } = useCompanies();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Data State
    const [factors, setFactors] = useState<any[]>([]);

    // Form State
    const [selectedCompany, setSelectedCompany] = useState('');
    const [activeTab, setActiveTab] = useState<'scope1' | 'scope2' | 'scope3'>('scope1');

    const currentMonthStr = new Date().toISOString().slice(0, 7);
    const [periodValue, setPeriodValue] = useState(currentMonthStr);

    // Entry Form
    const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
    const [selectedFactorId, setSelectedFactorId] = useState<number | ''>('');
    const [quantity, setQuantity] = useState<number | ''>('');
    const [calculatedValue, setCalculatedValue] = useState<number>(0);
    const [notification, setNotification] = useState<{ msg: string, type: 'success' | 'error' } | null>(null);

    useEffect(() => {
        fetchFactors();
    }, [user]);

    useEffect(() => {
        if (companies.length > 0 && !selectedCompany) {
            setSelectedCompany(companies[0].id);
        }
    }, [companies]);

    useEffect(() => {
        // Real-time calculation effect
        if (quantity && selectedFactorId) {
            const factor = factors.find(f => f.id === Number(selectedFactorId));
            if (factor) {
                const result = calculateCo2(Number(quantity), factor);
                setCalculatedValue(result);
            }
        } else {
            setCalculatedValue(0);
        }
    }, [quantity, selectedFactorId, factors]);

    const fetchFactors = async () => {
        try {
            const { data: factorsData } = await supabase
                .from('emission_factors')
                .select('*');
            setFactors(factorsData || []);
        } catch (error) {
            console.error('Error fetching data:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedCompany || !selectedFactorId || !quantity) return;

        setSaving(true);
        setNotification(null);

        try {
            const [yearStr, monthStr] = periodValue.split('-');

            const { error } = await supabase.from('emission_entries').upsert({
                company_id: selectedCompany,
                factor_id: Number(selectedFactorId),
                quantity: Number(quantity),
                calculated_co2e: calculatedValue,
                scope_type: activeTab, // Denormalized for query ease
                period_year: Number(yearStr),
                period_month: Number(monthStr),
                evidence_url: null // TODO: Add file upload later
            }, { onConflict: 'company_id,factor_id,period_year,period_month' });

            if (error) throw error;

            setNotification({ msg: 'Veri başarıyla kaydedildi!', type: 'success' });
            // Reset form partially
            setQuantity('');
            setCalculatedValue(0);

        } catch (error: any) {
            setNotification({ msg: `Hata: ${error.message}`, type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    const filteredFactors = factors.filter(f => f.scope_type === activeTab);

    // Group factors that share a group_name (e.g. "Soğutucu Gazlar") into a single
    // "Emisyon Kaynağı" entry; a secondary "Tür" select then picks the exact variant.
    // Sources without a group_name behave exactly as before (no tür selector).
    const sourceOptions = useMemo(() => {
        const seenGroups = new Set<string>();
        const options: { key: string; label: string; isGroup: boolean }[] = [];
        filteredFactors.forEach(f => {
            if (f.group_name) {
                if (!seenGroups.has(f.group_name)) {
                    seenGroups.add(f.group_name);
                    options.push({ key: f.group_name, label: f.group_name, isGroup: true });
                }
            } else {
                options.push({ key: String(f.id), label: `${f.source_name} (${f.unit})`, isGroup: false });
            }
        });
        return options;
    }, [filteredFactors]);

    const variantOptions = selectedGroupKey
        ? filteredFactors.filter(f => f.group_name === selectedGroupKey)
        : [];

    const currentFactor = factors.find(f => f.id === Number(selectedFactorId));

    const handleSourceChange = (value: string) => {
        if (!value) {
            setSelectedGroupKey(null);
            setSelectedFactorId('');
            return;
        }
        if (value.startsWith('group:')) {
            setSelectedGroupKey(value.slice(6));
            setSelectedFactorId('');
        } else {
            setSelectedGroupKey(null);
            setSelectedFactorId(Number(value.slice(7)));
        }
    };

    if (loading || companiesLoading) return <div className="p-8 text-center text-slate-500 dark:text-slate-400">Veriler yükleniyor...</div>;
    if (!companies.length) return <div className="p-8 text-center text-red-500">Lütfen önce Dashboard veya Veritabanından Şirket ekleyin.</div>;

    return (
        <div className="max-w-5xl mx-auto space-y-8 animate-in slide-in-from-bottom-4 duration-500 pb-20">
            <div className="flex flex-col md:flex-row md:items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Veri Girişi</h1>
                    <p className="text-slate-500 dark:text-slate-400 text-sm">Emisyon kaynaklarını seçerek karbon ayak izi hesaplayın.</p>
                </div>
            </div>

            {notification && (
                <div className={`p-4 rounded-xl flex items-center gap-3 border ${notification.type === 'success' ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800' : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800'}`}>
                    <AlertCircle size={20} />
                    {notification.msg}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Left Column: Form */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Company & Period Selector Card */}
                    <div className="bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div>
                            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Şirket Seçimi</label>
                            <div className="relative">
                                <select
                                    value={selectedCompany}
                                    onChange={(e) => setSelectedCompany(e.target.value)}
                                    className="w-full appearance-none px-4 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl border-none focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-700 dark:text-slate-200 font-medium"
                                >
                                    {companies.map(c => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                                <div className="absolute right-4 top-3.5 pointer-events-none text-slate-400">
                                    <ArrowRight size={16} className="rotate-90" />
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Dönem (Ay)</label>
                            <input
                                type="month"
                                value={periodValue}
                                max={currentMonthStr}
                                onChange={(e) => setPeriodValue(e.target.value)}
                                required
                                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl border-none focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-700 dark:text-slate-200 font-medium"
                            />
                        </div>
                    </div>

                    {/* Main Entry Card */}
                    <div className="bg-surface dark:bg-dark-surface rounded-2xl shadow-card border border-slate-100 dark:border-dark-border overflow-hidden">
                        {/* Scope Tabs - Duralux Style */}
                        <div className="flex border-b border-slate-50 dark:border-dark-border bg-slate-50/50 dark:bg-slate-800/50">
                            {[
                                { id: 'scope1', label: 'Kapsam 1 (Doğrudan)', icon: Factory, color: 'text-primary dark:text-green-400' },
                                { id: 'scope2', label: 'Kapsam 2 (Enerji)', icon: Zap, color: 'text-amber-500' },
                                { id: 'scope3', label: 'Kapsam 3 (Dolaylı)', icon: Truck, color: 'text-blue-500' }
                            ].map((scope) => (
                                <button
                                    key={scope.id}
                                    onClick={() => { setActiveTab(scope.id as any); setSelectedGroupKey(null); setSelectedFactorId(''); setQuantity(''); }}
                                    className={`flex-1 py-4 flex items-center justify-center gap-2 text-sm font-medium transition-all relative ${activeTab === scope.id ? 'bg-white dark:bg-dark-surface text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-white/50 dark:hover:bg-slate-700/50'}`}
                                >
                                    <scope.icon size={18} className={activeTab === scope.id ? scope.color : 'text-slate-400'} />
                                    <span className="hidden sm:inline">{scope.label}</span>
                                    {activeTab === scope.id && <div className={`absolute top-0 left-0 w-full h-0.5 ${scope.id === 'scope1' ? 'bg-primary dark:bg-green-500' : scope.id === 'scope2' ? 'bg-amber-500' : 'bg-blue-500'}`} />}
                                </button>
                            ))}
                        </div>

                        <form onSubmit={handleSubmit} className="p-8 space-y-6">
                            <div>
                                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Emisyon Kaynağı</label>
                                <select
                                    value={selectedGroupKey ? `group:${selectedGroupKey}` : (selectedFactorId ? `factor:${selectedFactorId}` : '')}
                                    onChange={(e) => handleSourceChange(e.target.value)}
                                    required
                                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl border-none focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-700 dark:text-slate-200 placeholder:text-slate-400"
                                >
                                    <option value="">Kaynak seçiniz...</option>
                                    {sourceOptions.map(opt => (
                                        <option key={opt.key} value={opt.isGroup ? `group:${opt.key}` : `factor:${opt.key}`}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {selectedGroupKey && (
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Tür</label>
                                    <select
                                        value={selectedFactorId}
                                        onChange={(e) => setSelectedFactorId(Number(e.target.value))}
                                        required
                                        className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl border-none focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-700 dark:text-slate-200"
                                    >
                                        <option value="">Tür seçiniz...</option>
                                        {variantOptions.map(f => (
                                            <option key={f.id} value={f.id}>{f.variant_name} ({f.unit})</option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div>
                                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                                    Miktar ({currentFactor?.unit || 'Birim'})
                                </label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        value={quantity}
                                        onChange={(e) => setQuantity(Number(e.target.value))}
                                        required
                                        min="0"
                                        step="0.01"
                                        className="w-full pl-4 pr-12 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl border-none focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-700 dark:text-slate-200 font-medium placeholder:text-slate-400 placeholder:font-normal"
                                        placeholder="0.00"
                                    />
                                    <div className="absolute right-4 top-3 text-sm text-slate-400 font-medium pointer-events-none">
                                        {currentFactor?.unit || '-'}
                                    </div>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>

                {/* Right Column: Calculations */}
                <div className="space-y-6">
                    <div className="bg-primary/5 dark:bg-primary/10 p-6 rounded-2xl border border-primary/10 dark:border-primary/20 sticky top-24">
                        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">Hesaplanan Emisyon</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-8">Girdiğiniz değerlere göre tahmini CO2 karşılığı.</p>

                        <div className="flex flex-col items-center justify-center py-6 bg-white dark:bg-dark-surface rounded-xl shadow-sm border border-slate-100 dark:border-dark-border mb-8">
                            <h2 className="text-4xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">
                                {calculatedValue.toFixed(2)}
                            </h2>
                            <span className="text-sm font-medium text-slate-400 mt-1">tCO2e</span>
                        </div>

                        <div className="bg-white dark:bg-dark-surface p-4 rounded-xl border border-slate-100 dark:border-dark-border mb-6">
                            <div className="flex justify-between items-center text-sm mb-2">
                                <span className="text-slate-500 dark:text-slate-400">Seçilen Faktör:</span>
                                <span className="font-medium text-slate-700 dark:text-slate-200">{currentFactor?.source_name || '-'}</span>
                            </div>
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-slate-500 dark:text-slate-400">Çarpan:</span>
                                <span className="font-medium text-slate-700 dark:text-slate-200">{currentFactor?.factor_value || 0}</span>
                            </div>
                        </div>

                        <button
                            onClick={handleSubmit}
                            disabled={saving || calculatedValue <= 0}
                            className="w-full bg-primary hover:bg-green-800 text-white font-semibold py-4 rounded-xl transition-all duration-200 shadow-lg shadow-green-900/20 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed hover:translate-y-[-2px] active:translate-y-0"
                        >
                            {saving ? 'Kaydediliyor...' : <><Save size={20} /> Kaydet</>}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
