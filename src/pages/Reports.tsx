import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCompanies } from '../hooks/useCompanies';
import { Download, Building, Calendar } from 'lucide-react';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, BarElement, Title, Tooltip, Legend, ArcElement, Filler } from 'chart.js';
import { Line, Doughnut, Bar } from 'react-chartjs-2';
import { sumByScope, sumByPeriod, sumBySource } from '../utils/emissionAggregations';
import { SCOPE_LABELS, entryName, entryPeriod, entryUnit, filterByPeriod, formatNumber, formatPeriodLabel, formatQuantity, hasFactorSource, type ReportEntry } from '../utils/reportData';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Title, Tooltip, Legend, ArcElement, Filler);

const chartOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
        legend: { display: false },
        tooltip: {
            backgroundColor: '#1E293B',
            padding: 12,
            titleFont: { family: 'Inter', size: 13 },
            bodyFont: { family: 'Inter', size: 13 },
            cornerRadius: 8,
            displayColors: false,
        }
    },
    scales: {
        x: {
            grid: { display: false },
            ticks: { font: { family: 'Inter' }, color: '#94a3b8' }
        },
        y: {
            border: { dash: [4, 4] },
            grid: { color: '#f1f5f9', drawBorder: false },
            ticks: { font: { family: 'Inter' }, color: '#94a3b8' }
        }
    }
};

export default function Reports() {
    const { companies } = useCompanies();
    const [selectedCompany, setSelectedCompany] = useState<string>('');
    const [entries, setEntries] = useState<ReportEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [preparingPdf, setPreparingPdf] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (companies.length > 0 && !selectedCompany) {
            setSelectedCompany(companies[0].id);
        }
    }, [companies]);

    useEffect(() => {
        if (!selectedCompany) return;
        // Ignore a slow answer for a company that is no longer selected.
        let current = true;
        const fetchEntries = async () => {
            setLoading(true);
            setEntries([]);
            setError(null);
            const { data, error: fetchError } = await supabase
                .from('emission_entries')
                .select('*, emission_factors(source_name, unit)')
                .eq('company_id', selectedCompany)
                .order('period_year', { ascending: false })
                .order('period_month', { ascending: false });
            if (!current) return;
            setEntries((data || []) as ReportEntry[]);
            if (fetchError) setError('Kayıtlar yüklenemedi. Sayfayı yenileyip tekrar deneyin.');
            setLoading(false);
        };
        fetchEntries();
        return () => { current = false; };
    }, [selectedCompany]);

    const invalidRange = !!from && !!to && from > to;
    const reportData = invalidRange ? [] : filterByPeriod(entries, from, to);

    const scopeTotals = sumByScope(reportData);
    const scopeChartData = {
        labels: ['Kapsam 1', 'Kapsam 2', 'Kapsam 3'],
        datasets: [{
            data: [scopeTotals.scope1, scopeTotals.scope2, scopeTotals.scope3],
            backgroundColor: ['#ef4444', '#f59e0b', '#3b82f6'],
            borderWidth: 0,
            hoverOffset: 4,
        }],
    };
    const hasScopeData = scopeChartData.datasets[0].data.some((d) => d > 0);

    const periodTotals = sumByPeriod(reportData);
    const trendChartData = {
        labels: periodTotals.map(p => formatPeriodLabel(p.period)),
        datasets: [{
            label: 'Toplam Emisyon',
            data: periodTotals.map(p => p.total),
            fill: true,
            backgroundColor: 'rgba(45, 90, 39, 0.1)',
            borderColor: '#2D5A27',
            borderWidth: 2,
            tension: 0.4,
            pointBackgroundColor: '#FFFFFF',
            pointBorderColor: '#2D5A27',
            pointBorderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 6,
        }],
    };

    const sourceTotals = sumBySource(reportData);
    const sourceChartData = {
        labels: sourceTotals.map(s => s.source),
        datasets: [{
            label: 'Toplam Emisyon (tCO2e)',
            data: sourceTotals.map(s => s.total),
            backgroundColor: '#2D5A27',
            borderRadius: 6,
            maxBarThickness: 28,
        }],
    };

    const generatePDF = async () => {
        const company = companies.find(c => c.id === selectedCompany);
        if (!company) return;
        setPreparingPdf(true);
        setError(null);
        try {
            const [{ buildEmissionReport }, { loadPdfFonts }] = await Promise.all([
                import('../utils/pdfReports'),
                import('../utils/pdfFonts'),
            ]);
            const doc = buildEmissionReport({ company, entries: reportData, from, to, date: new Date() }, await loadPdfFonts());
            doc.save(`${company.name}_Emisyon_Raporu.pdf`);
        } catch (pdfError) {
            console.error('PDF error:', pdfError);
            setError('PDF hazırlanamadı. Tekrar deneyin.');
        } finally {
            setPreparingPdf(false);
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500 pb-10">
            {/* Page Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Raporlar & Analiz</h1>
                    <p className="text-slate-500 dark:text-slate-400 text-sm">Emisyon dökümlerini inceleyin ve dışa aktarın.</p>
                </div>
            </div>

            {/* Filter Bar */}
            <div className="bg-surface dark:bg-dark-surface p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-dark-border flex flex-col xl:flex-row gap-4 xl:items-center justify-between">
                <div className="flex flex-col md:flex-row md:items-center gap-4">
                    <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 border border-transparent focus-within:border-primary/20 focus-within:ring-2 focus-within:ring-primary/10 transition-all flex-1 md:flex-none">
                        <Building size={16} className="text-slate-400" />
                        <select
                            value={selectedCompany}
                            onChange={(e) => setSelectedCompany(e.target.value)}
                            className="bg-transparent outline-none text-sm font-medium w-full md:w-48 appearance-none dark:bg-slate-800"
                        >
                            {companies.map(c => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-800 px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 text-sm font-medium">
                        <Calendar size={16} className="text-slate-400" />
                        <input type="month" aria-label="Başlangıç ayı" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="bg-transparent outline-none dark:[color-scheme:dark]" />
                        <span aria-hidden="true">-</span>
                        <input type="month" aria-label="Bitiş ayı" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="bg-transparent outline-none dark:[color-scheme:dark]" />
                        {(from || to) && (
                            <button type="button" onClick={() => { setFrom(''); setTo(''); }} className="underline underline-offset-2">Tüm dönemler</button>
                        )}
                    </div>
                </div>

                <button
                    onClick={generatePDF}
                    disabled={reportData.length === 0 || preparingPdf}
                    className="w-full xl:w-auto shrink-0 flex items-center justify-center gap-2 bg-slate-800 dark:bg-slate-700 text-white px-6 py-2.5 rounded-xl hover:bg-slate-700 dark:hover:bg-slate-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-slate-900/10 text-sm font-medium"
                >
                    <Download size={18} />
                    {preparingPdf ? 'Hazırlanıyor...' : 'PDF İndir'}
                </button>
            </div>

            {(invalidRange || error) && (
                <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
                    {invalidRange ? 'Başlangıç ayı bitiş ayından sonra olamaz.' : error}
                </p>
            )}

            {/* Totals */}
            <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {([
                    ['Toplam', scopeTotals.scope1 + scopeTotals.scope2 + scopeTotals.scope3],
                    [SCOPE_LABELS.scope1, scopeTotals.scope1],
                    [SCOPE_LABELS.scope2, scopeTotals.scope2],
                    [SCOPE_LABELS.scope3, scopeTotals.scope3],
                ] as const).map(([label, value]) => (
                    <div key={label} className="bg-surface dark:bg-dark-surface p-4 rounded-2xl border border-slate-100 dark:border-dark-border">
                        <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
                        <dd className="text-xl font-bold text-slate-800 dark:text-slate-100 tabular-nums">{formatNumber(value)} <span className="text-sm font-medium text-slate-400">tCO2e</span></dd>
                    </div>
                ))}
            </dl>

            {/* Visual Report Templates */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border">
                    <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-6">Aylık / Yıllık Emisyon Trendi</h3>
                    <div className="h-[280px] w-full">
                        {periodTotals.length > 0 ? (
                            <Line data={trendChartData} options={chartOptions} />
                        ) : (
                            <div className="h-full flex items-center justify-center text-slate-400">Görüntülenecek trend verisi yok</div>
                        )}
                    </div>
                </div>

                <div className="bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border">
                    <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-6">Kapsam Dağılımı</h3>
                    <div className="h-[220px] flex items-center justify-center relative">
                        {hasScopeData ? (
                            <Doughnut
                                data={scopeChartData}
                                options={{
                                    maintainAspectRatio: false,
                                    cutout: '75%',
                                    plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } }
                                }}
                            />
                        ) : (
                            <div className="text-slate-400">Veri yok</div>
                        )}
                    </div>
                </div>

                <div className="lg:col-span-3 bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border">
                    <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-6">Kaynak Bazlı En Büyük Emisyonlar</h3>
                    <div className="h-[280px] w-full">
                        {sourceTotals.length > 0 ? (
                            <Bar data={sourceChartData} options={chartOptions} />
                        ) : (
                            <div className="h-full flex items-center justify-center text-slate-400">Görüntülenecek veri yok</div>
                        )}
                    </div>
                </div>
            </div>

            {/* Data Table */}
            <div className="bg-surface dark:bg-dark-surface rounded-2xl shadow-card border border-slate-100 dark:border-dark-border overflow-hidden">
                <div className="p-6 border-b border-slate-50 dark:border-dark-border flex justify-between items-center">
                    <h2 className="font-bold text-slate-800 dark:text-slate-100">Detaylı Döküm</h2>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50/50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 text-xs uppercase font-semibold">
                            <tr>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border">Dönem</th>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border">Kaynak</th>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border">Kapsam</th>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border">Miktar</th>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border">Faktör kaynağı</th>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border text-right">Hesaplanan (tCO2e)</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-dark-border">
                            {loading ? (
                                <tr><td colSpan={6} className="p-12 text-center text-slate-500 dark:text-slate-400">Yükleniyor...</td></tr>
                            ) : reportData.length === 0 ? (
                                <tr><td colSpan={6} className="p-12 text-center text-slate-400">{entries.length ? 'Seçilen dönemde kayıt yok.' : 'Bu şirket için kayıt bulunamadı.'}</td></tr>
                            ) : (
                                reportData.map((row) => (
                                    <tr key={row.id} className="group hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                        <td className="px-6 py-4 text-slate-600 dark:text-slate-300 text-sm font-medium">
                                            {formatPeriodLabel(entryPeriod(row))}
                                        </td>
                                        <td className="px-6 py-4 text-slate-800 dark:text-slate-100 text-sm font-medium">
                                            {entryName(row)}
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${row.scope_type === 'scope1' ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-100 dark:border-red-900/30' :
                                                row.scope_type === 'scope2' ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-900/30' :
                                                    'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/30'
                                                }`}>
                                                {SCOPE_LABELS[row.scope_type]}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-slate-600 dark:text-slate-300 text-sm">
                                            {formatQuantity(row.quantity)} <span className="text-xs text-slate-400 ml-0.5">{entryUnit(row)}</span>
                                        </td>
                                        <td className="px-6 py-4 text-slate-600 dark:text-slate-300 text-xs">
                                            {hasFactorSource(row)
                                                ? row.factor_url
                                                    ? <a href={row.factor_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{row.factor_publication}, {row.factor_year}</a>
                                                    : <span className="break-words">{row.factor_publication}, {row.factor_year} (elle girildi)</span>
                                                : 'Kaynak belirtilmemiş'}
                                        </td>
                                        <td className="px-6 py-4 text-right font-bold text-slate-800 dark:text-slate-100">
                                            {formatNumber(row.calculated_co2e, 4)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
