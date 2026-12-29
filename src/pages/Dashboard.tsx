import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement } from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { Building2, Factory, Leaf } from 'lucide-react';
import StatCard from '../components/ui/StatCard';
import { monthlyTrend, sumByScope, type AggregatableEntry } from '../utils/emissionAggregations';
import { formatNumber, formatPeriodLabel } from '../utils/reportData';

// Register necessary Chart.js components
ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

export default function Dashboard() {
    const { role, user } = useAuth();
    const [companyCount, setCompanyCount] = useState(0);
    const [entries, setEntries] = useState<AggregatableEntry[]>([]);
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    const [trendRange, setTrendRange] = useState<'6' | '12' | 'all'>('12');

    useEffect(() => {
        if (user) {
            fetchDashboardData();
        }
    }, [user]);

    const fetchDashboardData = async () => {
        let query = supabase.from('companies').select('*');
        if (role === 'consultant') {
            query = query.eq('consultant_id', user!.id);
        }
        const [companiesResult, entriesResult] = await Promise.all([
            query,
            supabase.from('emission_entries').select('calculated_co2e, scope_type, period_year, period_month'),
        ]);
        if (companiesResult.error || entriesResult.error) {
            setStatus('error');
            return;
        }
        setCompanyCount(companiesResult.data.length);
        setEntries(entriesResult.data as AggregatableEntry[]);
        setStatus('ready');
    };

    const totalCo2 = entries.reduce((sum, entry) => sum + entry.calculated_co2e, 0);
    const show = (value: string | number) => (status === 'ready' ? value : '-');
    const emptyText = (text: string) => ({ loading: 'Yükleniyor...', error: 'Yüklenemedi', ready: text })[status];

    const trend = monthlyTrend(entries, trendRange === 'all' ? 'all' : Number(trendRange));
    const hasTrend = trend.some(({ total }) => total !== null);
    const trendData = {
        labels: trend.map(({ period }) => formatPeriodLabel(period)),
        datasets: [{
            label: 'Toplam Emisyon',
            data: trend.map(({ total }) => total),
            backgroundColor: '#4d9a43',
            borderRadius: 6,
            maxBarThickness: 40,
        }],
    };

    const scopeTotals = sumByScope(entries);
    const scopeValues = [scopeTotals.scope1, scopeTotals.scope2, scopeTotals.scope3];
    const hasScopes = scopeValues.some((value) => value > 0);
    const scopeData = {
        labels: ['Kapsam 1', 'Kapsam 2', 'Kapsam 3'],
        datasets: [{ data: scopeValues, backgroundColor: ['#ef4444', '#f59e0b', '#3b82f6'], borderWidth: 0, hoverOffset: 4 }],
    };

    const chartOptions: any = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                display: false,
            },
            tooltip: {
                backgroundColor: '#1E293B',
                padding: 12,
                titleFont: { family: 'Inter', size: 13 },
                bodyFont: { family: 'Inter', size: 13 },
                cornerRadius: 8,
                displayColors: false,
                callbacks: { label: (item: { parsed: { y: number } }) => `${formatNumber(item.parsed.y)} tCO2e` },
            }
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: { font: { family: 'Inter' }, color: '#94a3b8' }
            },
            y: {
                beginAtZero: true,
                title: { display: true, text: 'tCO2e', color: '#94a3b8', font: { family: 'Inter' } },
                border: { dash: [4, 4] },
                grid: { color: '#f1f5f9', drawBorder: false }, // Soft grid
                ticks: { font: { family: 'Inter' }, color: '#94a3b8' }
            }
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500 pb-10">
            {/* Page Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Genel Durum</h1>
                    <p className="text-slate-500 dark:text-slate-400 text-sm">Karbon ayak izi verilerinizin anlık özeti.</p>
                </div>
                <button
                    onClick={fetchDashboardData}
                    className="px-4 py-2 bg-white dark:bg-dark-surface border border-slate-200 dark:border-dark-border text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 transition-all shadow-sm"
                >
                    Verileri Yenile
                </button>
            </div>

            {status === 'error' && (
                <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
                    Veriler yüklenemedi. Bağlantınızı kontrol edip "Verileri Yenile" düğmesine basın.
                </p>
            )}

            {/* Stats Cards Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <StatCard
                    label="Toplam Emisyon"
                    value={show(formatNumber(totalCo2))}
                    subValue="tCO2e"
                    icon={Leaf}
                    color="green"
                />
                <StatCard
                    label="Aktif Şirketler"
                    value={show(companyCount)}
                    icon={Building2}
                    color="blue"
                />
                <StatCard
                    label="Veri Girişleri"
                    value={show(entries.length)}
                    icon={Factory}
                    color="amber"
                />
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Main Curve Chart - Takes 2 cols */}
                <div className="lg:col-span-2 bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border">
                    <div className="flex items-center justify-between mb-6">
                        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Emisyon Trendi</h3>
                        <select
                            aria-label="Trend dönemi"
                            value={trendRange}
                            onChange={(e) => setTrendRange(e.target.value as typeof trendRange)}
                            className="bg-slate-50 dark:bg-slate-800 border-none text-xs text-slate-500 dark:text-slate-400 rounded-lg px-2 py-1 outline-none cursor-pointer">
                            <option value="6">Son 6 Ay</option>
                            <option value="12">Son 12 Ay</option>
                            <option value="all">Tüm Dönemler</option>
                        </select>
                    </div>

                    <div className="h-[300px] w-full">
                        {hasTrend ? (
                            <Bar data={trendData} options={chartOptions} />
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-slate-400">
                                <Leaf size={48} className="mb-2 opacity-10" />
                                <p>{emptyText('Bu dönemde kayıt yok')}</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Doughnut Chart - Takes 1 col */}
                <div className="bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border">
                    <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-6">Kapsam Dağılımı</h3>
                    <div className="h-[250px] flex items-center justify-center relative">
                        {hasScopes ? (
                            <Doughnut
                                data={scopeData}
                                options={{
                                    maintainAspectRatio: false,
                                    cutout: '75%',
                                    plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } }
                                }}
                            />
                        ) : (
                            <div className="flex flex-col items-center justify-center text-slate-400">
                                <p>{emptyText('Veri yok')}</p>
                            </div>
                        )}
                        {/* Center Text for Doughnut */}
                        {hasScopes && (
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <div className="text-center">
                                    <p className="text-xs text-slate-400">Toplam</p>
                                    <p className="text-xl font-bold text-slate-800 dark:text-slate-100">{formatNumber(totalCo2, 0)}</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
