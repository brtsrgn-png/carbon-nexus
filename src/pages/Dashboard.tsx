import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, ArcElement, Filler } from 'chart.js';
import { Line, Doughnut } from 'react-chartjs-2';
import { Building2, Factory, Leaf, FileCheck } from 'lucide-react';
import StatCard from '../components/ui/StatCard';

// Register necessary Chart.js components
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, ArcElement, Filler);

export default function Dashboard() {
    const { role, user } = useAuth();
    const [stats, setStats] = useState({ totalCo2: 0, companyCount: 0, entryCount: 0 });
    const [chartData, setChartData] = useState<any>(null);
    const [scopeData, setScopeData] = useState<any>(null);

    useEffect(() => {
        if (user) {
            fetchDashboardData();
        }
    }, [user]);

    const fetchDashboardData = async () => {
        // 1. Fetch Companies
        let query = supabase.from('companies').select('*');
        if (role === 'consultant') {
            query = query.eq('consultant_id', user!.id);
        }
        const { data: companiesData } = await query;
        const companyList = companiesData || [];

        // 2. Fetch Emission Entries
        let entriesQuery = supabase.from('emission_entries').select('*, companies(name)');
        const { data: entriesData } = await entriesQuery;
        const entries = entriesData || [];

        // 3. Calculate Stats
        const totalCo2 = entries.reduce((acc: number, curr: any) => acc + curr.calculated_co2e, 0);

        setStats({
            totalCo2: totalCo2,
            companyCount: companyList.length,
            entryCount: entries.length,
        });

        // 4. Prepare Chart Data (Total CO2 per Company) - Changed to Line Area Chart for Duralux look
        const co2ByCompany: Record<string, number> = {};
        entries.forEach((e: any) => {
            const name = e.companies?.name || 'Bilinmeyen';
            co2ByCompany[name] = (co2ByCompany[name] || 0) + e.calculated_co2e;
        });

        setChartData({
            labels: Object.keys(co2ByCompany),
            datasets: [
                {
                    label: 'Toplam Emisyon',
                    data: Object.values(co2ByCompany),
                    fill: true,
                    backgroundColor: 'rgba(45, 90, 39, 0.1)', // Duralux style gradient-like fill
                    borderColor: '#2D5A27',
                    borderWidth: 2,
                    tension: 0.4, // Curved lines
                    pointBackgroundColor: '#FFFFFF',
                    pointBorderColor: '#2D5A27',
                    pointBorderWidth: 2,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                },
            ],
        });

        // 5. Scope Distribution
        const scopeDist: Record<string, number> = { scope1: 0, scope2: 0, scope3: 0 };
        entries.forEach((e: any) => {
            if (scopeDist[e.scope_type] !== undefined) {
                scopeDist[e.scope_type] += e.calculated_co2e;
            }
        });

        setScopeData({
            labels: ['Kapsam 1', 'Kapsam 2', 'Kapsam 3'],
            datasets: [
                {
                    data: [scopeDist.scope1, scopeDist.scope2, scopeDist.scope3],
                    backgroundColor: [
                        '#ef4444',
                        '#f59e0b',
                        '#3b82f6',
                    ],
                    borderWidth: 0,
                    hoverOffset: 4,
                },
            ],
        });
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
            }
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: { font: { family: 'Inter' }, color: '#94a3b8' }
            },
            y: {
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

            {/* Stats Cards Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                    label="Toplam Emisyon"
                    value={stats.totalCo2.toFixed(2)}
                    subValue="tCO2e"
                    icon={Leaf}
                    color="green"
                    trend={{ value: 12, isPositive: false }} // Fake trend for UI demo
                />
                <StatCard
                    label="Aktif Şirketler"
                    value={stats.companyCount}
                    icon={Building2}
                    color="blue"
                />
                <StatCard
                    label="Veri Girişleri"
                    value={stats.entryCount}
                    icon={Factory}
                    color="amber"
                />
                <StatCard
                    label="Tamamlanan Raporlar"
                    value="3"
                    icon={FileCheck}
                    color="purple"
                    trend={{ value: 100, isPositive: true }}
                />
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Main Curve Chart - Takes 2 cols */}
                <div className="lg:col-span-2 bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border">
                    <div className="flex items-center justify-between mb-6">
                        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Emisyon Trendi</h3>
                        <select className="bg-slate-50 dark:bg-slate-800 border-none text-xs text-slate-500 dark:text-slate-400 rounded-lg px-2 py-1 outline-none cursor-pointer">
                            <option>Son 12 Ay</option>
                            <option>Son 30 Gün</option>
                        </select>
                    </div>

                    <div className="h-[300px] w-full">
                        {chartData && chartData.labels.length > 0 ? (
                            <Line data={chartData} options={chartOptions} />
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-slate-400">
                                <Leaf size={48} className="mb-2 opacity-10" />
                                <p>Görüntülenecek trend verisi yok</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Doughnut Chart - Takes 1 col */}
                <div className="bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border">
                    <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-6">Kapsam Dağılımı</h3>
                    <div className="h-[250px] flex items-center justify-center relative">
                        {scopeData && scopeData.datasets[0].data.some((d: number) => d > 0) ? (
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
                                <p>Veri yok</p>
                            </div>
                        )}
                        {/* Center Text for Doughnut */}
                        {scopeData && scopeData.datasets[0].data.some((d: number) => d > 0) && (
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <div className="text-center">
                                    <p className="text-xs text-slate-400">Toplam</p>
                                    <p className="text-xl font-bold text-slate-800 dark:text-slate-100">{stats.totalCo2.toFixed(0)}</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
