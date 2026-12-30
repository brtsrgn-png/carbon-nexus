import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useCompanies } from '../hooks/useCompanies';
import { calculateCo2, convertQuantity, describeFactor, isSameActivity, isUsableSource, suggestFactor, type EmissionFactor } from '../utils/calculations';
import { entryName, entryUnit, formatNumber, formatQuantity, type ReportEntry } from '../utils/reportData';
import { SCOPE3_CATEGORIES, SCOPE_DEFINITIONS, SCOPE_STANDARD_URL } from '../utils/scopes';
import { Save, Factory, Zap, Truck, AlertCircle, ArrowRight } from 'lucide-react';

const FIELD = 'w-full px-4 py-3 bg-slate-50 dark:bg-slate-900 rounded-xl border-none focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-700 dark:text-slate-200 placeholder:text-slate-400';
const LABEL = 'block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2';

type FactorForm = { value: number | ''; basis: 'kg' | 'ton'; publication: string; year: number | '' };
const EMPTY_FACTOR: FactorForm = { value: '', basis: 'kg', publication: '', year: '' };

const toNumber = (value: string): number | '' => value === '' ? '' : Number(value);

export default function DataEntry() {
    const { user } = useAuth();
    const { companies, loading: companiesLoading } = useCompanies();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Data State
    const [factors, setFactors] = useState<EmissionFactor[]>([]);

    // Form State
    const [selectedCompany, setSelectedCompany] = useState('');
    const [activeTab, setActiveTab] = useState<'scope1' | 'scope2' | 'scope3'>('scope1');

    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [periodValue, setPeriodValue] = useState(currentMonthStr);

    // Entry Form
    const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
    const [selectedFactorId, setSelectedFactorId] = useState<number | ''>('');
    const [quantity, setQuantity] = useState<number | ''>('');
    const [unit, setUnit] = useState('');
    const [previousUnit, setPreviousUnit] = useState<string | null>(null); // Set while a quantity conversion can be offered
    const [factorForm, setFactorForm] = useState<FactorForm>(EMPTY_FACTOR);
    const [conflict, setConflict] = useState<{ existing: ReportEntry; canAddSeparately: boolean } | null>(null);
    const [notification, setNotification] = useState<{ msg: string, type: 'success' | 'error' } | null>(null);

    useEffect(() => {
        fetchFactors();
    }, [user]);

    useEffect(() => {
        if (companies.length > 0 && !selectedCompany) {
            setSelectedCompany(companies[0].id);
        }
    }, [companies]);

    const fetchFactors = async () => {
        try {
            const { data: factorsData, error } = await supabase
                .from('emission_factors')
                .select('*')
                .order('id');
            if (error) throw error;
            setFactors(((factorsData || []) as EmissionFactor[]).filter(isUsableSource));
        } catch (error) {
            console.error('Error fetching data:', error);
            setNotification({ msg: 'Emisyon faktörleri yüklenemedi. Sayfayı yenileyip tekrar deneyin.', type: 'error' });
        } finally {
            setLoading(false);
        }
    };

    const currentFactor = factors.find(f => f.id === Number(selectedFactorId));
    const unitOptions = currentFactor?.unit_options ?? [];
    const suggestion = currentFactor ? suggestFactor(currentFactor, unit) : null;
    const suggestionApplied = !!suggestion && factorForm.value === suggestion.value && factorForm.basis === suggestion.basis
        && factorForm.publication === currentFactor?.source_publication && factorForm.year === currentFactor?.year;
    const calculatedValue = quantity && factorForm.value !== ''
        ? calculateCo2(quantity, { factor_value: factorForm.value, factor_basis: factorForm.basis }) : 0;
    const convertedQuantity = previousUnit && quantity ? convertQuantity(quantity, previousUnit, unit, unitOptions) : null;

    // A pending overwrite question is only valid for the exact values it was asked about.
    const clearMessages = () => { setConflict(null); setNotification(null); };

    const factorFromSuggestion = (source: EmissionFactor, forUnit: string): FactorForm => {
        const suggested = suggestFactor(source, forUnit);
        return suggested ? { ...suggested, publication: source.source_publication!, year: source.year! } : EMPTY_FACTOR;
    };

    const selectSource = (source?: EmissionFactor) => {
        const units = source?.unit_options?.map(([name]) => name) ?? [];
        setSelectedFactorId(source?.id ?? '');
        setUnit(source && units.includes(source.unit) ? source.unit : units[0] ?? '');
        setPreviousUnit(null);
        setFactorForm(EMPTY_FACTOR);
    };

    // A factor is always per selected unit, so it cannot stay when the unit changes.
    const changeUnit = (next: string) => {
        clearMessages();
        setPreviousUnit(unit);
        setUnit(next);
        setFactorForm(suggestionApplied && currentFactor ? factorFromSuggestion(currentFactor, next) : { ...factorForm, value: '' });
    };

    // An edited value no longer belongs to the suggested publication.
    const changeFactorValue = (change: Partial<FactorForm>) => {
        clearMessages();
        setFactorForm({ ...factorForm, ...(suggestionApplied && { publication: '', year: '' }), ...change });
    };

    const saveEntry = async (existingId?: string) => {
        if (!currentFactor) return;
        const [year, month] = periodValue.split('-').map(Number);
        const values = {
            company_id: selectedCompany,
            factor_id: currentFactor.id,
            quantity: Number(quantity),
            calculated_co2e: calculatedValue, // Recalculated by the database on save
            scope_type: currentFactor.scope_type,
            period_year: year,
            period_month: month,
            factor_value: Number(factorForm.value),
            factor_unit: unit,
            factor_basis: factorForm.basis,
            factor_publication: factorForm.publication.trim(),
            factor_year: Number(factorForm.year),
        };

        const request = existingId
            ? supabase.from('emission_entries').update(values).eq('id', existingId)
            : supabase.from('emission_entries').insert(values);
        const { data, error } = await request.select('calculated_co2e');
        if (error) throw error;
        // Row level security hides rows instead of failing, so an empty result means nothing was saved.
        if (!data?.length) throw new Error('Kayıt güncellenemedi. Bu şirket için yetkiniz olmayabilir.');

        setNotification({ msg: `Veri kaydedildi: ${formatNumber(data[0].calculated_co2e, 4)} tCO2e`, type: 'success' });
        setQuantity('');
        setPreviousUnit(null);
    };

    const runSave = async (save: () => Promise<void>) => {
        setSaving(true);
        clearMessages();
        try {
            await save();
        } catch (error) {
            const message = (error as { message?: string }).message ?? 'Bilinmeyen hata';
            setNotification({ msg: `Hata: ${message}`, type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedCompany || !currentFactor || !quantity || factorForm.value === '' || !factorForm.publication.trim() || !/^\d{4}-\d{2}$/.test(periodValue)) return;

        runSave(async () => {
            const [year, month] = periodValue.split('-').map(Number);
            const { data, error } = await supabase
                .from('emission_entries')
                .select('*, emission_factors(id, source_name, unit, group_name, variant_name, is_active)')
                .eq('company_id', selectedCompany)
                .eq('period_year', year)
                .eq('period_month', month);
            if (error) throw error;

            const rows = (data || []) as unknown as (ReportEntry & { emission_factors: EmissionFactor })[];
            const existing = rows.find(row => row.emission_factors.id === currentFactor.id)
                ?? rows.find(row => isSameActivity(row.emission_factors, currentFactor));
            if (existing) {
                setConflict({ existing, canAddSeparately: existing.emission_factors.id !== currentFactor.id });
                return;
            }
            await saveEntry();
        });
    };

    const filteredFactors = factors.filter(f => f.scope_type === activeTab);

    // Group factors that share a group_name (e.g. "Soğutucu Gazlar") into a single
    // "Emisyon Kaynağı" entry; a secondary "Tür" select then picks the exact variant.
    // Sources without a group_name behave exactly as before (no tür selector).
    const sourceOptions = useMemo(() => {
        const seenGroups = new Set<string>();
        const options: { key: string; label: string; category: number | null }[] = [];
        filteredFactors.forEach(f => {
            if (f.group_name && seenGroups.has(f.group_name)) return;
            if (f.group_name) seenGroups.add(f.group_name);
            options.push({
                key: f.group_name ? `group:${f.group_name}` : `factor:${f.id}`,
                label: f.group_name ?? f.source_name,
                category: f.scope3_category ?? null,
            });
        });
        return options;
    }, [filteredFactors]);
    const sourceOption = (option: { key: string; label: string }) => <option key={option.key} value={option.key}>{option.label}</option>;

    const variantOptions = selectedGroupKey
        ? filteredFactors.filter(f => f.group_name === selectedGroupKey)
        : [];

    const handleSourceChange = (value: string) => {
        clearMessages();
        setSelectedGroupKey(value.startsWith('group:') ? value.slice(6) : null);
        selectSource(value.startsWith('factor:') ? factors.find(f => f.id === Number(value.slice(7))) : undefined);
    };

    if (loading || companiesLoading) return <div className="p-8 text-center text-slate-500 dark:text-slate-400">Veriler yükleniyor...</div>;
    if (!companies.length) return <div className="p-8 text-center text-red-500">Lütfen önce Dashboard veya Veritabanından Şirket ekleyin.</div>;

    if (!factors.length) return <div className="p-8 text-center text-red-500">{notification?.msg ?? 'Emisyon kaynakları henüz hazır değil. Veritabanı güncellemesini (turkiye_factors_and_units.sql) çalıştırın.'}</div>;

    return (
        <div className="max-w-5xl mx-auto space-y-8 animate-in slide-in-from-bottom-4 duration-500 pb-20">
            <div className="flex flex-col md:flex-row md:items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Veri Girişi</h1>
                    <p className="text-slate-500 dark:text-slate-400 text-sm">Tüketim miktarını, birimini ve emisyon faktörünü girerek karbon ayak izini hesaplayın.</p>
                </div>
            </div>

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
                                    onChange={(e) => { clearMessages(); setSelectedCompany(e.target.value); }}
                                    className="w-full appearance-none px-4 py-3 bg-slate-50 dark:bg-slate-900 rounded-xl border-none focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-700 dark:text-slate-200 font-medium"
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
                                onChange={(e) => { clearMessages(); setPeriodValue(e.target.value); }}
                                required
                                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900 rounded-xl border-none focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-700 dark:text-slate-200 font-medium dark:[color-scheme:dark]"
                            />
                        </div>
                    </div>

                    {/* Main Entry Card */}
                    <div className="bg-surface dark:bg-dark-surface rounded-2xl shadow-card border border-slate-100 dark:border-dark-border overflow-hidden">
                        {/* Scope Tabs - Duralux Style */}
                        <div className="flex border-b border-slate-50 dark:border-dark-border bg-slate-50/50 dark:bg-slate-800/50">
                            {([
                                { id: 'scope1', label: 'Kapsam 1 (Doğrudan)', icon: Factory, color: 'text-primary dark:text-green-400' },
                                { id: 'scope2', label: 'Kapsam 2 (Enerji)', icon: Zap, color: 'text-amber-500' },
                                { id: 'scope3', label: 'Kapsam 3 (Dolaylı)', icon: Truck, color: 'text-blue-500' }
                            ] as const).map((scope) => (
                                <button
                                    key={scope.id}
                                    onClick={() => { clearMessages(); setActiveTab(scope.id); setSelectedGroupKey(null); selectSource(); setQuantity(''); }}
                                    className={`flex-1 py-4 flex items-center justify-center gap-2 text-sm font-medium transition-all relative ${activeTab === scope.id ? 'bg-white dark:bg-dark-surface text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-white/50 dark:hover:bg-slate-700/50'}`}
                                >
                                    <scope.icon size={18} className={activeTab === scope.id ? scope.color : 'text-slate-400'} />
                                    <span className="hidden sm:inline">{scope.label}</span>
                                    {activeTab === scope.id && <div className={`absolute top-0 left-0 w-full h-0.5 ${scope.id === 'scope1' ? 'bg-primary dark:bg-green-500' : scope.id === 'scope2' ? 'bg-amber-500' : 'bg-blue-500'}`} />}
                                </button>
                            ))}
                        </div>

                        <p className="px-6 sm:px-8 pt-6 text-sm text-slate-600 dark:text-slate-300">
                            <strong className="font-semibold text-slate-800 dark:text-slate-100">Kapsam {activeTab.slice(-1)}:</strong> {SCOPE_DEFINITIONS[activeTab]}{' '}
                            <a href={SCOPE_STANDARD_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 whitespace-nowrap">TSRS 2, Ek A</a>
                        </p>

                        <form id="entry-form" onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
                            <div>
                                <label htmlFor="entry-source" className={LABEL}>Emisyon Kaynağı</label>
                                <select
                                    id="entry-source"
                                    value={selectedGroupKey ? `group:${selectedGroupKey}` : (selectedFactorId ? `factor:${selectedFactorId}` : '')}
                                    onChange={(e) => handleSourceChange(e.target.value)}
                                    required
                                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900 rounded-xl border-none focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-700 dark:text-slate-200 placeholder:text-slate-400"
                                >
                                    <option value="">Kaynak seçiniz...</option>
                                    {activeTab === 'scope3'
                                        ? SCOPE3_CATEGORIES.map((name, index) => {
                                            const options = sourceOptions.filter(option => option.category === index + 1);
                                            return options.length > 0 && <optgroup key={name} label={`${index + 1}. ${name}`}>{options.map(sourceOption)}</optgroup>;
                                        })
                                        : sourceOptions.map(sourceOption)}
                                </select>
                            </div>

                            {selectedGroupKey && (
                                <div>
                                    <label htmlFor="entry-variant" className={LABEL}>Tür</label>
                                    <select
                                        id="entry-variant"
                                        value={selectedFactorId}
                                        onChange={(e) => { clearMessages(); selectSource(factors.find(f => f.id === Number(e.target.value))); }}
                                        required
                                        className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900 rounded-xl border-none focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-700 dark:text-slate-200"
                                    >
                                        <option value="">Tür seçiniz...</option>
                                        {variantOptions.map(f => (
                                            <option key={f.id} value={f.id}>{f.variant_name}</option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {currentFactor && (
                                <>
                                    <div>
                                        <div className="grid grid-cols-[1fr_8rem] sm:grid-cols-[1fr_12rem] gap-3">
                                            <div>
                                                <label htmlFor="entry-quantity" className={LABEL}>Tüketim Miktarı</label>
                                                <input
                                                    id="entry-quantity"
                                                    type="number"
                                                    value={quantity}
                                                    onChange={(e) => { clearMessages(); setPreviousUnit(null); setQuantity(toNumber(e.target.value)); }}
                                                    required
                                                    min="0.000001"
                                                    step="any"
                                                    className={FIELD}
                                                    placeholder="0"
                                                />
                                            </div>
                                            <div>
                                                <label htmlFor="entry-unit" className={LABEL}>Birim</label>
                                                <select id="entry-unit" value={unit} onChange={(e) => changeUnit(e.target.value)} className={FIELD}>
                                                    {unitOptions.map(([name]) => <option key={name} value={name}>{name}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                        {convertedQuantity !== null && convertedQuantity !== quantity && (
                                            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                                                {formatQuantity(Number(quantity))} {previousUnit} = {formatQuantity(convertedQuantity)} {unit}.{' '}
                                                <button type="button" onClick={() => { clearMessages(); setQuantity(convertedQuantity); setPreviousUnit(null); }} className="font-semibold text-primary dark:text-green-400 underline underline-offset-2">Miktarı çevir</button>
                                            </p>
                                        )}
                                    </div>

                                    <fieldset className="space-y-4 pt-6 border-t border-slate-100 dark:border-dark-border">
                                        <legend className="sr-only">Emisyon faktörü</legend>
                                        <div className="grid sm:grid-cols-[1fr_12rem] gap-3">
                                            <div>
                                                <label htmlFor="factor-value" className={LABEL}>Emisyon Faktörü</label>
                                                <input
                                                    id="factor-value"
                                                    type="number"
                                                    value={factorForm.value}
                                                    onChange={(e) => changeFactorValue({ value: toNumber(e.target.value) })}
                                                    required
                                                    min="0"
                                                    step="any"
                                                    className={FIELD}
                                                    placeholder="0"
                                                />
                                            </div>
                                            <div>
                                                <label htmlFor="factor-basis" className={LABEL}>Faktör Birimi</label>
                                                <select id="factor-basis" value={factorForm.basis} onChange={(e) => changeFactorValue({ basis: e.target.value as 'kg' | 'ton' })} className={FIELD}>
                                                    <option value="kg">kg CO2e/{unit}</option>
                                                    <option value="ton">tCO2e/{unit}</option>
                                                </select>
                                            </div>
                                        </div>
                                        {suggestion && !suggestionApplied && (
                                            <p className="text-sm text-slate-600 dark:text-slate-300">
                                                Türkiye önerisi: {describeFactor({ factor_value: suggestion.value, factor_basis: suggestion.basis, unit })} ({currentFactor.year}).{' '}
                                                <button type="button" onClick={() => { clearMessages(); setFactorForm(factorFromSuggestion(currentFactor, unit)); }} className="font-semibold text-primary dark:text-green-400 underline underline-offset-2">Öneriyi kullan</button>
                                            </p>
                                        )}
                                        {!suggestion && (
                                            <p className="text-sm text-slate-600 dark:text-slate-300">
                                                {currentFactor.factor_value === null
                                                    ? 'Bu kaynak için Türkiye\'ye özgü resmî bir değer bulunamadı. Kullandığınız faktörü ve kaynağını girin.'
                                                    : `${unit} birimi için öneri yok. Bu birime ait faktörü ve kaynağını girin.`}
                                            </p>
                                        )}
                                        <div className="grid sm:grid-cols-[1fr_12rem] gap-3">
                                            <div>
                                                <label htmlFor="factor-publication" className={LABEL}>Faktörün Kaynağı</label>
                                                <input
                                                    id="factor-publication"
                                                    type="text"
                                                    value={factorForm.publication}
                                                    onChange={(e) => { clearMessages(); setFactorForm({ ...factorForm, publication: e.target.value }); }}
                                                    required
                                                    maxLength={300}
                                                    className={FIELD}
                                                    placeholder="Yayın, kurum ya da tedarikçi"
                                                />
                                            </div>
                                            <div>
                                                <label htmlFor="factor-year" className={LABEL}>Yılı</label>
                                                <input
                                                    id="factor-year"
                                                    type="number"
                                                    value={factorForm.year}
                                                    onChange={(e) => { clearMessages(); setFactorForm({ ...factorForm, year: toNumber(e.target.value) }); }}
                                                    required
                                                    min="1990"
                                                    max={now.getFullYear()}
                                                    step="1"
                                                    className={FIELD}
                                                />
                                            </div>
                                        </div>
                                    </fieldset>
                                </>
                            )}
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
                                {formatNumber(calculatedValue, calculatedValue > 0 && calculatedValue < 1 ? 4 : 2)}
                            </h2>
                            <span className="text-sm font-medium text-slate-400 mt-1">tCO2e</span>
                        </div>

                        {notification && (
                            <div role={notification.type === 'error' ? 'alert' : 'status'} className={`mb-6 text-sm p-4 rounded-xl flex items-center gap-3 border ${notification.type === 'success' ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800' : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800'}`}>
                                <AlertCircle size={20} className="shrink-0" />
                                {notification.msg}
                            </div>
                        )}

                        {conflict && (
                            <div role="alert" className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4 mb-6 text-sm text-amber-900 dark:text-amber-200">
                                <p className="font-semibold mb-1">Bu ay için kayıt var</p>
                                <p className="mb-3">
                                    {entryName(conflict.existing)}: {formatQuantity(conflict.existing.quantity)} {entryUnit(conflict.existing)}, {formatNumber(conflict.existing.calculated_co2e, 4)} tCO2e.
                                    {conflict.canAddSeparately && ' Eski kaynak listesiyle girilmiş. Ayrı eklersen aynı tüketim iki kez sayılabilir.'}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" disabled={saving} onClick={() => runSave(() => saveEntry(conflict.existing.id))} className="px-3 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-medium">Üzerine yaz</button>
                                    {conflict.canAddSeparately && (
                                        <button type="button" disabled={saving} onClick={() => runSave(() => saveEntry())} className="px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 font-medium">Ayrı ekle</button>
                                    )}
                                    <button type="button" disabled={saving} onClick={() => setConflict(null)} className="px-3 py-2 rounded-lg font-medium">Vazgeç</button>
                                </div>
                            </div>
                        )}

                        <button
                            type="submit"
                            form="entry-form"
                            disabled={saving || !!conflict}
                            className="w-full bg-primary hover:bg-green-800 text-white font-semibold py-4 rounded-xl transition-all duration-200 shadow-lg shadow-green-900/20 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed hover:translate-y-[-2px] active:translate-y-0"
                        >
                            {saving ? 'Kaydediliyor...' : <><Save size={20} /> Kaydet</>}
                        </button>

                        <div className="bg-white dark:bg-dark-surface p-4 rounded-xl border border-slate-100 dark:border-dark-border mt-6">
                            {suggestion && currentFactor ? (
                                <dl className="space-y-3 text-sm">
                                    <div>
                                        <dt className="text-slate-500 dark:text-slate-400">Türkiye önerisi</dt>
                                        <dd className="font-medium text-slate-700 dark:text-slate-200">{describeFactor({ factor_value: suggestion.value, factor_basis: suggestion.basis, unit })}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-500 dark:text-slate-400">Kaynak ve yıl</dt>
                                        <dd className="font-medium text-slate-700 dark:text-slate-200">
                                            <a href={currentFactor.source_url ?? undefined} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-primary dark:hover:text-green-400">
                                                {currentFactor.source_publication}
                                            </a>
                                            , {currentFactor.year}
                                        </dd>
                                    </div>
                                    {currentFactor.source_note && (
                                        <div>
                                            <dt className="text-slate-500 dark:text-slate-400">Açıklama</dt>
                                            <dd className="text-xs text-slate-600 dark:text-slate-300 break-words">{currentFactor.source_note}</dd>
                                        </div>
                                    )}
                                </dl>
                            ) : (
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    {currentFactor
                                        ? currentFactor.source_note ?? 'Bu kaynak için faktörü siz giriyorsunuz.'
                                        : 'Kaynak seçince varsa Türkiye önerisi, yayını ve yılı burada görünür.'}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
