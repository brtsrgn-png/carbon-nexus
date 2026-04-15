import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { jsPDF } from 'jspdf';
import { Download, Building, Filter, Calendar } from 'lucide-react';

export default function Reports() {
    const { user } = useAuth();
    const [companies, setCompanies] = useState<any[]>([]);
    const [selectedCompany, setSelectedCompany] = useState<string>('');
    const [reportData, setReportData] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchCompanies();
    }, [user]);

    useEffect(() => {
        if (selectedCompany) {
            fetchReportData(selectedCompany);
        } else {
            setReportData([]);
        }
    }, [selectedCompany]);

    const fetchCompanies = async () => {
        const { data } = await supabase.from('companies').select('*').eq('consultant_id', user!.id);
        setCompanies(data || []);
        if (data && data.length > 0) setSelectedCompany(data[0].id);
    };

    const fetchReportData = async (companyId: string) => {
        setLoading(true);
        // Fetch emission entries with factor details
        const { data } = await supabase
            .from('emission_entries')
            .select('*, emission_factors(source_name, unit)')
            .eq('company_id', companyId)
            .order('entry_date', { ascending: false });

        setReportData(data || []);
        setLoading(false);
    };

    const generatePDF = () => {
        const company = companies.find(c => c.id === selectedCompany);
        if (!company) return;

        const doc = new jsPDF();

        // Header
        doc.setFontSize(22);
        doc.setTextColor(45, 90, 39); // Nexus Green
        doc.text('CarbonNexus Emisyon Raporu', 20, 20);

        // Company Info
        doc.setFontSize(12);
        doc.setTextColor(100);
        doc.text(`Şirket: ${company.name}`, 20, 35);
        doc.text(`Sektör: ${company.sector}`, 20, 42);
        doc.text(`Tarih: ${new Date().toLocaleDateString('tr-TR')}`, 20, 49);

        // Line
        doc.setDrawColor(200);
        doc.line(20, 55, 190, 55);

        // Summary Stats
        const totalCo2 = reportData.reduce((acc, curr) => acc + curr.calculated_co2e, 0);

        doc.setFontSize(14);
        doc.setTextColor(0);
        doc.text(`Toplam Karbon Ayak İzi: ${totalCo2.toFixed(4)} tCO2e`, 20, 70);

        // Table Header
        let yPos = 90;
        doc.setFontSize(10);
        doc.setFillColor(245, 247, 250); // Light slate
        doc.rect(20, yPos - 5, 170, 8, 'F');
        doc.setFont('helvetica', 'bold');

        doc.text('Tarih', 25, yPos);
        doc.text('Kaynak', 55, yPos);
        doc.text('Miktar', 105, yPos);
        doc.text('Kapsam', 135, yPos);
        doc.text('tCO2e', 165, yPos);

        // Table Rows
        yPos += 10;
        doc.setFont('helvetica', 'normal');

        reportData.forEach((row) => {
            if (yPos > 270) {
                doc.addPage();
                yPos = 20;
            }

            const date = new Date(row.entry_date).toLocaleDateString('tr-TR');
            const source = row.emission_factors?.source_name || '-';
            const quantity = `${row.quantity} ${row.emission_factors?.unit}`;
            const scope = row.scope_type.toUpperCase();
            const co2 = row.calculated_co2e.toFixed(4);

            doc.text(date, 25, yPos);
            doc.text(source, 55, yPos);
            doc.text(quantity, 105, yPos);
            doc.text(scope, 135, yPos);
            doc.text(co2, 165, yPos);

            doc.setDrawColor(240);
            doc.line(20, yPos + 2, 190, yPos + 2); // Separator
            yPos += 10;
        });

        // Footer
        doc.setFontSize(8);
        doc.setTextColor(150);
        doc.text('Bu rapor CarbonNexus tarafından oluşturulmuştur.', 20, 285);

        doc.save(`${company.name}_Emisyon_Raporu.pdf`);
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
            <div className="bg-surface dark:bg-dark-surface p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-dark-border flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="flex items-center gap-4 w-full md:w-auto">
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
                    <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 border border-transparent transition-all hidden md:flex">
                        <Calendar size={16} className="text-slate-400" />
                        <span className="text-sm font-medium">Tüm Zamanlar</span>
                    </div>
                </div>

                <button
                    onClick={generatePDF}
                    disabled={reportData.length === 0}
                    className="w-full md:w-auto flex items-center justify-center gap-2 bg-slate-800 dark:bg-slate-700 text-white px-6 py-2.5 rounded-xl hover:bg-slate-700 dark:hover:bg-slate-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-slate-900/10 text-sm font-medium"
                >
                    <Download size={18} />
                    PDF İndir
                </button>
            </div>

            {/* Data Table */}
            <div className="bg-surface dark:bg-dark-surface rounded-2xl shadow-card border border-slate-100 dark:border-dark-border overflow-hidden">
                <div className="p-6 border-b border-slate-50 dark:border-dark-border flex justify-between items-center">
                    <h2 className="font-bold text-slate-800 dark:text-slate-100">Detaylı Döküm</h2>
                    <div className="flex items-center gap-2">
                        <button className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-slate-400 transition-colors">
                            <Filter size={18} />
                        </button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50/50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 text-xs uppercase font-semibold">
                            <tr>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border">Tarih</th>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border">Kaynak</th>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border">Kapsam</th>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border">Miktar</th>
                                <th className="px-6 py-4 border-b border-slate-100 dark:border-dark-border text-right">Hesaplanan (tCO2e)</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-dark-border">
                            {loading ? (
                                <tr><td colSpan={5} className="p-12 text-center text-slate-500 dark:text-slate-400">Yükleniyor...</td></tr>
                            ) : reportData.length === 0 ? (
                                <tr><td colSpan={5} className="p-12 text-center text-slate-400">Bu şirket için kayıt bulunamadı.</td></tr>
                            ) : (
                                reportData.map((row) => (
                                    <tr key={row.id} className="group hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                        <td className="px-6 py-4 text-slate-600 dark:text-slate-300 text-sm font-medium">
                                            {new Date(row.entry_date).toLocaleDateString('tr-TR')}
                                        </td>
                                        <td className="px-6 py-4 text-slate-800 dark:text-slate-100 text-sm font-medium">
                                            {row.emission_factors?.source_name}
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${row.scope_type === 'scope1' ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-100 dark:border-red-900/30' :
                                                row.scope_type === 'scope2' ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-900/30' :
                                                    'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/30'
                                                }`}>
                                                {row.scope_type.toUpperCase()}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-slate-600 dark:text-slate-300 text-sm">
                                            {row.quantity} <span className="text-xs text-slate-400 ml-0.5">{row.emission_factors?.unit}</span>
                                        </td>
                                        <td className="px-6 py-4 text-right font-bold text-slate-800 dark:text-slate-100">
                                            {row.calculated_co2e.toFixed(4)}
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
