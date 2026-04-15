import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Plus, Building2, MapPin, Factory, Search, X, Pencil, Trash2 } from 'lucide-react';

interface Company {
    id: string;
    name: string;
    sector: string;
    production_unit?: string;
}

export default function Companies() {
    const { user } = useAuth();
    const [companies, setCompanies] = useState<Company[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [editingId, setEditingId] = useState<string | null>(null);

    // Form State
    const [formData, setFormData] = useState({
        name: '',
        sector: '',
        production_unit: ''
    });

    useEffect(() => {
        fetchCompanies();
    }, [user]);

    const fetchCompanies = async () => {
        try {
            const { data, error } = await supabase
                .from('companies')
                .select('*')
                .order('name');

            if (error) throw error;
            setCompanies(data || []);
        } catch (error) {
            console.error('Error fetching companies:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleOpenModal = (company?: Company) => {
        if (company) {
            setEditingId(company.id);
            setFormData({
                name: company.name,
                sector: company.sector,
                production_unit: company.production_unit || ''
            });
        } else {
            setEditingId(null);
            setFormData({ name: '', sector: '', production_unit: '' });
        }
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingId) {
                // Update
                const { error } = await supabase
                    .from('companies')
                    .update({
                        name: formData.name,
                        sector: formData.sector,
                        production_unit: formData.production_unit || null,
                    })
                    .eq('id', editingId);

                if (error) throw error;
            } else {
                // Create
                const { error } = await supabase
                    .from('companies')
                    .insert([
                        {
                            name: formData.name,
                            sector: formData.sector,
                            production_unit: formData.production_unit || null,
                            consultant_id: user?.id
                        }
                    ]);

                if (error) throw error;
            }

            setIsModalOpen(false);
            fetchCompanies();
        } catch (error) {
            console.error('Error saving company:', error);
            alert('İşlem sırasında bir hata oluştu.');
        }
    };

    const handleDeleteCompany = async (id: string, name: string) => {
        if (!window.confirm(`${name} şirketi silinecek. Emin misiniz?`)) return;

        try {
            const { error } = await supabase
                .from('companies')
                .delete()
                .eq('id', id);

            if (error) throw error;
            fetchCompanies();
        } catch (error) {
            console.error('Error deleting company:', error);
            alert('Silme işlemi başarısız. Şirkete bağlı veriler olabilir.');
        }
    };

    const filteredCompanies = companies.filter(company =>
        company.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        company.sector.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Şirket Yönetimi</h1>
                    <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">Portföyünüzdeki şirketleri buradan yönetebilirsiniz.</p>
                </div>
                <button
                    onClick={() => handleOpenModal()}
                    className="flex items-center gap-2 bg-primary hover:bg-green-700 text-white px-5 py-2.5 rounded-xl font-medium transition-colors shadow-lg shadow-green-900/20"
                >
                    <Plus size={18} />
                    Yeni Şirket Ekle
                </button>
            </div>

            {/* Search Bar */}
            <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                <input
                    type="text"
                    placeholder="Şirket ara..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-white dark:bg-dark-surface border border-slate-100 dark:border-dark-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 dark:text-slate-100 placeholder:text-slate-400"
                />
            </div>

            {/* Loading State */}
            {loading ? (
                <div className="flex items-center justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredCompanies.map((company) => (
                        <div key={company.id} className="bg-white dark:bg-dark-surface p-6 rounded-2xl border border-slate-100 dark:border-dark-border hover:shadow-lg hover:shadow-slate-200/50 dark:hover:shadow-none transition-all duration-300 group relative">
                            {/* Actions */}
                            <div className="absolute top-4 right-4 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                    onClick={() => handleOpenModal(company)}
                                    className="p-2 text-slate-400 hover:text-primary hover:bg-green-50 dark:hover:bg-green-900/20 rounded-lg transition-colors"
                                >
                                    <Pencil size={18} />
                                </button>
                                <button
                                    onClick={() => handleDeleteCompany(company.id, company.name)}
                                    className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                >
                                    <Trash2 size={18} />
                                </button>
                            </div>

                            <div className="flex justify-between items-start mb-4 pr-16">
                                <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-xl text-primary dark:text-green-400">
                                    <Building2 size={24} />
                                </div>
                            </div>

                            <span className="inline-block px-3 py-1 mb-2 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold rounded-full uppercase tracking-wider">
                                {company.sector}
                            </span>
                            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-2 truncate" title={company.name}>{company.name}</h3>

                            <div className="space-y-2 mt-4 pt-4 border-t border-slate-50 dark:border-dark-border/50">
                                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                                    <Factory size={16} />
                                    <span>Üretim: <span className="text-slate-700 dark:text-slate-300 font-medium">{company.production_unit || '-'}</span></span>
                                </div>
                                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                                    <MapPin size={16} />
                                    <span>Lokasyon: <span className="text-slate-700 dark:text-slate-300 font-medium">Türkiye</span></span>
                                </div>
                            </div>
                        </div>
                    ))}

                    {filteredCompanies.length === 0 && (
                        <div className="col-span-full py-12 text-center text-slate-400 dark:text-slate-500">
                            Kayıtlı şirket bulunamadı.
                        </div>
                    )}
                </div>
            )}

            {/* Create/Edit Company Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <div className="bg-white dark:bg-dark-surface w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-700">
                        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50">
                            <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100">
                                {editingId ? 'Şirketi Düzenle' : 'Yeni Şirket Ekle'}
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                                <X size={20} />
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Şirket Adı</label>
                                <input
                                    type="text"
                                    required
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    className="w-full px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary"
                                    placeholder="Örn: Yeşil Enerji A.Ş."
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Sektör</label>
                                <select
                                    required
                                    value={formData.sector}
                                    onChange={(e) => setFormData({ ...formData, sector: e.target.value })}
                                    className="w-full px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary"
                                >
                                    <option value="">Seçiniz</option>
                                    <option value="Enerji">Enerji</option>
                                    <option value="Tekstil">Tekstil</option>
                                    <option value="Lojistik">Lojistik</option>
                                    <option value="Üretim">Üretim</option>
                                    <option value="Demir-Çelik">Demir-Çelik</option>
                                    <option value="Çimento">Çimento</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Üretim Birimi (Opsiyonel)</label>
                                <input
                                    type="text"
                                    value={formData.production_unit}
                                    onChange={(e) => setFormData({ ...formData, production_unit: e.target.value })}
                                    className="w-full px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary"
                                    placeholder="Örn: Ton Çelik"
                                />
                            </div>
                            <div className="pt-4 flex gap-3">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="flex-1 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium"
                                >
                                    İptal
                                </button>
                                <button
                                    type="submit"
                                    className="flex-1 px-4 py-2 rounded-xl bg-primary text-white hover:bg-green-700 font-medium shadow-lg shadow-green-900/20"
                                >
                                    {editingId ? 'Güncelle' : 'Kaydet'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
