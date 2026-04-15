import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Factory, Calendar } from 'lucide-react';

interface Product {
    id: string;
    name: string;
    cn_code: string;
    description?: string;
}

interface ProductionEntry {
    id: string;
    product_id: string;
    quantity: number;
    period_start: string;
    period_end: string;
    products?: { name: string, cn_code: string }; // Moved inside a nested object for join query
}

export default function ProductionEntry() {
    const { user } = useAuth();
    const [companies, setCompanies] = useState<any[]>([]);
    const [selectedCompany, setSelectedCompany] = useState<string>('');
    const [products, setProducts] = useState<Product[]>([]);
    const [entries, setEntries] = useState<ProductionEntry[]>([]);

    // Forms
    const [newProduct, setNewProduct] = useState({ name: '', cn_code: '', description: '' });
    const [newEntry, setNewEntry] = useState({
        product_id: '',
        quantity: '',
        period_start: '',
        period_end: ''
    });

    useEffect(() => {
        fetchCompanies();
    }, [user]);

    useEffect(() => {
        if (selectedCompany) {
            fetchProducts();
            fetchEntries();
        } else {
            setProducts([]);
            setEntries([]);
        }
    }, [selectedCompany]);

    const fetchCompanies = async () => {
        const { data } = await supabase.from('companies').select('*').eq('consultant_id', user!.id);
        setCompanies(data || []);
        if (data && data.length > 0) setSelectedCompany(data[0].id);
    };

    const fetchProducts = async () => {
        const { data } = await supabase.from('products').select('*').eq('company_id', selectedCompany);
        setProducts(data || []);
    };

    const fetchEntries = async () => {
        const { data } = await supabase
            .from('production_data')
            .select(`
                *,
                products ( name, cn_code )
            `)
            .eq('company_id', selectedCompany)
            .order('period_start', { ascending: false });

        setEntries(data || []);
    };

    const handleCreateProduct = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const { error } = await supabase.from('products').insert([{
                company_id: selectedCompany,
                ...newProduct
            }]);
            if (error) throw error;
            setNewProduct({ name: '', cn_code: '', description: '' });
            fetchProducts();
            alert('Ürün başarıyla eklendi.');
        } catch (error) {
            console.error(error);
            alert('Hata oluştu.');
        }
    };

    const handleCreateEntry = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const { error } = await supabase.from('production_data').insert([{
                company_id: selectedCompany,
                product_id: newEntry.product_id,
                quantity: parseFloat(newEntry.quantity),
                period_start: newEntry.period_start,
                period_end: newEntry.period_end
            }]);
            if (error) throw error;
            setNewEntry({ product_id: '', quantity: '', period_start: '', period_end: '' });
            fetchEntries();
            alert('Üretim verisi eklendi.');
        } catch (error) {
            console.error(error);
            alert('Hata oluştu.');
        }
    };

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">SKDM Üretim Verisi Girişi</h1>

            {/* Company Selector */}
            <div className="bg-surface dark:bg-dark-surface p-4 rounded-xl border border-slate-100 dark:border-dark-border">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Şirket Seçimi</label>
                <select
                    value={selectedCompany}
                    onChange={(e) => setSelectedCompany(e.target.value)}
                    className="w-full md:w-1/2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border-none outline-none"
                >
                    {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Product Definition Card */}
                <div className="bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border">
                    <h2 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-800 dark:text-slate-100">
                        <Factory className="text-primary" size={20} />
                        Yeni Ürün Tanımla
                    </h2>
                    <form onSubmit={handleCreateProduct} className="space-y-4">
                        <div>
                            <label className="text-xs font-semibold text-slate-500 uppercase">Ürün Adı</label>
                            <input
                                required
                                type="text"
                                value={newProduct.name}
                                onChange={e => setNewProduct({ ...newProduct, name: e.target.value })}
                                className="w-full mt-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border-none outline-none dark:text-white"
                                placeholder="Örn: Alaşımsız Çelik"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-500 uppercase">GTİP Kodu (CN Code)</label>
                            <input
                                required
                                type="text"
                                value={newProduct.cn_code}
                                onChange={e => setNewProduct({ ...newProduct, cn_code: e.target.value })}
                                className="w-full mt-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border-none outline-none dark:text-white"
                                placeholder="Örn: 7214 99 10"
                            />
                        </div>
                        <button type="submit" className="w-full py-2 bg-primary text-white rounded-xl font-medium hover:bg-green-700 transition">
                            Ürünü Kaydet
                        </button>
                    </form>
                </div>

                {/* Production Data Entry Card */}
                <div className="bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border">
                    <h2 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-800 dark:text-slate-100">
                        <Calendar className="text-blue-500" size={20} />
                        Üretim Verisi Gir
                    </h2>
                    <form onSubmit={handleCreateEntry} className="space-y-4">
                        <div>
                            <label className="text-xs font-semibold text-slate-500 uppercase">Ürün</label>
                            <select
                                required
                                value={newEntry.product_id}
                                onChange={e => setNewEntry({ ...newEntry, product_id: e.target.value })}
                                className="w-full mt-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border-none outline-none dark:text-white"
                            >
                                <option value="">Seçiniz...</option>
                                {products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.cn_code})</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-500 uppercase">Miktar (Ton)</label>
                            <input
                                required
                                type="number"
                                step="0.01"
                                value={newEntry.quantity}
                                onChange={e => setNewEntry({ ...newEntry, quantity: e.target.value })}
                                className="w-full mt-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border-none outline-none dark:text-white"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="text-xs font-semibold text-slate-500 uppercase">Başlangıç</label>
                                <input
                                    required
                                    type="date"
                                    value={newEntry.period_start}
                                    onChange={e => setNewEntry({ ...newEntry, period_start: e.target.value })}
                                    className="w-full mt-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border-none outline-none dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-slate-500 uppercase">Bitiş</label>
                                <input
                                    required
                                    type="date"
                                    value={newEntry.period_end}
                                    onChange={e => setNewEntry({ ...newEntry, period_end: e.target.value })}
                                    className="w-full mt-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border-none outline-none dark:text-white"
                                />
                            </div>
                        </div>
                        <button type="submit" className="w-full py-2 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 transition">
                            Veriyi Kaydet
                        </button>
                    </form>
                </div>
            </div>

            {/* List of Entries */}
            <div className="bg-surface dark:bg-dark-surface rounded-2xl border border-slate-100 dark:border-dark-border overflow-hidden">
                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-dark-border">
                    <h3 className="font-bold text-slate-700 dark:text-slate-300">Geçmiş Üretim Kayıtları</h3>
                </div>
                <table className="w-full text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500 font-semibold">
                        <tr>
                            <th className="p-4">Dönem</th>
                            <th className="p-4">Ürün</th>
                            <th className="p-4">GTİP</th>
                            <th className="p-4">Miktar (Ton)</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-dark-border">
                        {entries.map(entry => (
                            <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                <td className="p-4 text-sm text-slate-600 dark:text-slate-300">
                                    {new Date(entry.period_start).toLocaleDateString()} - {new Date(entry.period_end).toLocaleDateString()}
                                </td>
                                <td className="p-4 font-medium text-slate-800 dark:text-slate-100">{entry.products?.name}</td>
                                <td className="p-4 text-sm text-slate-500">{entry.products?.cn_code}</td>
                                <td className="p-4 font-bold text-slate-800 dark:text-slate-100">{entry.quantity}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
