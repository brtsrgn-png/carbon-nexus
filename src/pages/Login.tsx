import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';
import { Leaf } from 'lucide-react';

export default function Auth() {
    const [loading, setLoading] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLogin, setIsLogin] = useState(true);
    const [message, setMessage] = useState('');
    const [fullName, setFullName] = useState('');
    const [role, setRole] = useState<'consultant' | 'client'>('consultant');
    const navigate = useNavigate();

    const handleAuth = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setMessage('');

        try {
            if (isLogin) {
                const { error } = await supabase.auth.signInWithPassword({
                    email,
                    password,
                });
                if (error) throw error;
                navigate('/');
            } else {
                const { data, error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        data: {
                            full_name: fullName,
                            role: role,
                        },
                    },
                });
                if (error) throw error;

                // Profile creation is handled by Triggers usually, but here manually if needed
                // Assuming user runs the SQL triggers or we insert manually. 
                // For simplicity let's rely on manual insertion if trigger not present, or just let Supabase handle if configured.
                // But the schema I provided does not have a trigger. Let's insert into profiles manually.
                if (data.user) {
                    const { error: profileError } = await supabase
                        .from('profiles')
                        .insert([{ id: data.user.id, full_name: fullName, role: role }]);

                    if (profileError) {
                        console.error("Profil oluşturma hatası:", profileError);
                        setMessage('Kayıt oldu ancak profil oluşturulamadı.');
                    } else {
                        setMessage('Kayıt başarılı! Lütfen giriş yapın.');
                        setIsLogin(true);
                    }
                }
            }
        } catch (error: any) {
            setMessage(error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex h-screen w-full items-center justify-center bg-background px-4">
            <div className="w-full max-w-[450px] bg-surface rounded-2xl shadow-card overflow-hidden border border-slate-100">
                <div className="p-8">
                    <div className="flex flex-col items-center mb-8">
                        <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4">
                            <Leaf className="text-primary w-8 h-8" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-800">
                            {isLogin ? 'Tekrar Hoşgeldiniz' : 'Hesap Oluştur'}
                        </h2>
                        <p className="text-slate-500 text-sm mt-1">
                            CarbonNexus Platformuna Erişim
                        </p>
                    </div>

                    <form onSubmit={handleAuth} className="space-y-4">
                        {!isLogin && (
                            <>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Ad Soyad</label>
                                    <input
                                        type="text"
                                        required
                                        className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-slate-800 bg-white"
                                        placeholder="Ad Soyad"
                                        value={fullName}
                                        onChange={(e) => setFullName(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Rol</label>
                                    <select
                                        value={role}
                                        onChange={(e) => setRole(e.target.value as any)}
                                        className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all bg-white text-slate-800"
                                    >
                                        <option value="consultant">Danışman</option>
                                        <option value="client">Müşteri Temsilcisi</option>
                                    </select>
                                </div>
                            </>
                        )}

                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">E-posta</label>
                            <input
                                type="email"
                                required
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-slate-800 bg-white"
                                placeholder="ornek@sirket.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Şifre</label>
                            <input
                                type="password"
                                required
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-slate-800 bg-white"
                                placeholder="••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>

                        {message && (
                            <div className={`p-3 rounded-lg text-sm border ${message.includes('başarılı') ? 'bg-green-50 text-green-600 border-green-100' : 'bg-red-50 text-red-600 border-red-100'}`}>
                                {message}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-primary hover:bg-emerald-800 text-white font-semibold py-2.5 rounded-lg transition-all duration-200 shadow-lg shadow-primary/30"
                        >
                            {loading ? 'İşleniyor...' : (isLogin ? 'Giriş Yap' : 'Kayıt Ol')}
                        </button>
                    </form>

                    <div className="mt-6 text-center">
                        <button
                            onClick={() => setIsLogin(!isLogin)}
                            className="text-sm text-slate-500 hover:text-primary transition-colors hover:underline"
                        >
                            {isLogin ? 'Hesabınız yok mu? Kayıt olun' : 'Zaten hesabınız var mı? Giriş yapın'}
                        </button>
                    </div>
                </div>
                <div className="bg-slate-50 p-4 border-t border-slate-100 text-center text-xs text-slate-400">
                    &copy; 2026 CarbonNexus Inc.
                </div>
            </div>
        </div>
    );
}
