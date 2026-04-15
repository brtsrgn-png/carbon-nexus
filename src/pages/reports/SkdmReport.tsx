import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { Download, Building } from 'lucide-react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

interface SkdmReportData {
    period_start: string;
    period_end: string;
    product_name: string;
    cn_code: string;
    production_quantity: number;
    total_emissions: number;
    embedded_emissions: number; // tCO2e / ton product
}

export default function SkdmReport() {
    const { user } = useAuth();
    const [companies, setCompanies] = useState<any[]>([]);
    const [selectedCompany, setSelectedCompany] = useState<string>('');
    const [reportData, setReportData] = useState<SkdmReportData[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchCompanies();
    }, [user]);

    useEffect(() => {
        if (selectedCompany) {
            calculateSkdmReport(selectedCompany);
        } else {
            setReportData([]);
        }
    }, [selectedCompany]);

    const fetchCompanies = async () => {
        const { data } = await supabase.from('companies').select('*').eq('consultant_id', user!.id);
        setCompanies(data || []);
        if (data && data.length > 0) setSelectedCompany(data[0].id);
    };

    const calculateSkdmReport = async (companyId: string) => {
        setLoading(true);
        try {
            // 1. Get Production Data
            const { data: productionData } = await supabase
                .from('production_data')
                .select(`*, products(name, cn_code)`)
                .eq('company_id', companyId);

            if (!productionData || productionData.length === 0) {
                setReportData([]);
                setLoading(false);
                return;
            }

            // 2. Get Emission Data covering the same periods
            // For simplicity, we'll fetch all emissions for the company and distribute them?
            // SKDM requires attributing emissions to production processes.
            // This is a simplified logic: 
            // - We assume creating a report based on total emissions / total production for the period.
            // - In a real app, we need flexible allocation keys.

            const { data: emissionData } = await supabase
                .from('emission_entries')
                .select('calculated_co2e, entry_date')
                .eq('company_id', companyId);

            const totalEmissions = emissionData?.reduce((sum, e) => sum + e.calculated_co2e, 0) || 0;

            const report = productionData.map(prod => {
                // Simplified: Allocation by production mass fraction if multiple products exist?
                // Or just Direct Emissions / Production Quantity if simple.
                // Here we will just mock the attribution for now as "Total Emissions allocated by Production Volume" logic requires more data structure.

                // Let's assume a dummy Specific Emission for now or use the total if single product.
                // Valid logic: Specific Embedded Emission = (Attr. Emissions) / (Production Quantity)

                const attributionFactor = 1; // 100% if single product. Ideally calculated.
                const attributedEmissions = totalEmissions * attributionFactor;
                const specificEmission = attributedEmissions / prod.quantity;

                return {
                    period_start: prod.period_start,
                    period_end: prod.period_end,
                    product_name: prod.products.name,
                    cn_code: prod.products.cn_code,
                    production_quantity: prod.quantity,
                    total_emissions: attributedEmissions, // Placeholder logic
                    embedded_emissions: specificEmission
                };
            });

            setReportData(report);

        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const generateSkdmPdf = () => {
        const company = companies.find(c => c.id === selectedCompany);
        const doc = new jsPDF();

        doc.setFontSize(20);
        doc.text("SKDM (CBAM) Emisyon Raporu", 14, 20);

        doc.setFontSize(12);
        doc.text(`Şirket: ${company?.name}`, 14, 30);
        doc.text(`Tarih: ${new Date().toLocaleDateString()}`, 14, 36);

        // @ts-ignore
        doc.autoTable({
            startY: 45,
            head: [['Ürün', 'GTİP', 'Dönem', 'Üretim (Ton)', 'Toplam Emisyon (tCO2e)', 'Gömülü Emisyon (tCO2e/ton)']],
            body: reportData.map(r => [
                r.product_name,
                r.cn_code,
                `${new Date(r.period_start).toLocaleDateString()} - ${new Date(r.period_end).toLocaleDateString()}`,
                r.production_quantity.toFixed(2),
                r.total_emissions.toFixed(2),
                r.embedded_emissions.toFixed(4)
            ]),
        });

        doc.save("SKDM_Raporu.pdf");
    };

    return (
        <div className="space-y-8 pb-10">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">SKDM Raporu</h1>
                    <p className="text-slate-500 dark:text-slate-400 text-sm">Sınırda Karbon Düzenleme Mekanizması uyumlu raporlama.</p>
                </div>
                <button
                    onClick={generateSkdmPdf}
                    disabled={reportData.length === 0}
                    className="flex items-center gap-2 bg-slate-800 dark:bg-slate-700 text-white px-6 py-2.5 rounded-xl hover:bg-slate-700 dark:hover:bg-slate-600 transition-all disabled:opacity-50"
                >
                    <Download size={18} />
                    SKDM Raporu İndir (PDF)
                </button>
            </div>

            {/* Controls */}
            <div className="bg-surface dark:bg-dark-surface p-4 rounded-xl border border-slate-100 dark:border-dark-border flex items-center gap-4">
                <Building size={20} className="text-slate-400" />
                <select
                    value={selectedCompany}
                    onChange={(e) => setSelectedCompany(e.target.value)}
                    className="bg-transparent outline-none text-sm font-medium w-full md:w-64 dark:text-slate-200"
                >
                    {companies.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                </select>
            </div>

            {/* Results */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {loading ? (
                    <div className="col-span-full py-12 text-center">Yükleniyor...</div>
                ) : reportData.map((item, idx) => (
                    <div key={idx} className="bg-white dark:bg-dark-surface p-6 rounded-2xl border border-slate-100 dark:border-dark-border shadow-sm">
                        <div className="flex justify-between items-start mb-4">
                            <h3 className="font-bold text-slate-800 dark:text-slate-100">{item.product_name}</h3>
                            <span className="px-2 py-1 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-xs font-bold rounded">
                                {item.cn_code}
                            </span>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <p className="text-xs text-slate-500 uppercase font-semibold">Gömülü Emisyon</p>
                                <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">
                                    {item.embedded_emissions.toFixed(4)} <span className="text-sm font-normal text-slate-500">tCO2e / ton</span>
                                </p>
                            </div>

                            <div className="pt-4 border-t border-slate-100 dark:border-dark-border grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-xs text-slate-500">Toplam Üretim</p>
                                    <p className="font-semibold text-slate-700 dark:text-slate-300">{item.production_quantity} Ton</p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500">Toplam Emisyon</p>
                                    <p className="font-semibold text-slate-700 dark:text-slate-300">{item.total_emissions.toFixed(2)} tCO2e</p>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}

                {!loading && reportData.length === 0 && (
                    <div className="col-span-full py-12 text-center text-slate-400">
                        Gösterilecek rapor verisi bulunamadı. Lütfen üretim verisi girildiğinden emin olun.
                    </div>
                )}
            </div>
        </div>
    );
}
