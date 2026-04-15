import { useState } from 'react';
import { Bell, Search, Menu, User, Moon, Sun, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLocation } from 'react-router-dom';

// Icons object for cleaner usage
const Icons = { User, Moon, Sun, LogOut };

interface HeaderProps {
    toggleSidebar: () => void;
}

export default function Header({ toggleSidebar }: HeaderProps) {
    const { signOut, user, role, fullName } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const location = useLocation();
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);

    // Derive display values from auth context
    const displayName = fullName || user?.email?.split('@')[0] || 'Kullanıcı';
    const displayInitials = displayName
        .split(' ')
        .map((n: string) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
    const displayRole = role === 'consultant' ? 'Danışman' : role === 'client' ? 'Müşteri' : 'Kullanıcı';
    const displayEmail = user?.email || '';

    // Map routes to readable names
    const getPageTitle = (path: string) => {
        switch (path) {
            case '/': return 'Genel Bakış';
            case '/entry': return 'Veri Girişi';
            case '/reports': return 'Raporlar';
            default: return 'Sayfa';
        }
    };

    return (
        <header className="h-20 bg-surface dark:bg-dark-surface px-4 sm:px-8 flex items-center justify-between shadow-sm sticky top-0 z-20 transition-colors duration-300 border-b border-transparent dark:border-dark-border">
            {/* Left: Toggle & Breadcrumbs */}
            <div className="flex items-center gap-4 sm:gap-6">
                <button
                    onClick={toggleSidebar}
                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 dark:text-slate-400 lg:hidden"
                >
                    <Menu size={24} />
                </button>

                <div className="hidden md:block">
                    <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">{getPageTitle(location.pathname)}</h1>
                    <div className="flex items-center gap-2 text-sm text-slate-400 dark:text-slate-500 mt-1">
                        <span>Anasayfa</span>
                        <span>/</span>
                        <span className="text-primary dark:text-green-400 font-medium">{getPageTitle(location.pathname)}</span>
                    </div>
                </div>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-3 sm:gap-6">
                {/* Search */}
                <div className="hidden md:flex items-center bg-background dark:bg-dark-bg px-4 py-2.5 rounded-xl border border-transparent focus-within:border-primary/20 focus-within:ring-2 focus-within:ring-primary/10 transition-all w-64">
                    <Search size={18} className="text-slate-400 mr-2" />
                    <input
                        type="text"
                        placeholder="Ara..."
                        className="bg-transparent outline-none text-sm text-slate-600 dark:text-slate-300 w-full placeholder:text-slate-400"
                    />
                </div>

                {/* Notifications */}
                <button className="relative p-2 text-slate-400 hover:text-primary dark:hover:text-green-400 transition-colors">
                    <Bell size={22} />
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-surface dark:border-dark-surface"></span>
                </button>

                {/* Profile Dropdown */}
                <div className="relative">
                    <button
                        onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                        className="flex items-center gap-3 pl-3 sm:pl-6 border-l border-slate-100 dark:border-dark-border hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors py-1 rounded-l-none rounded-r-xl outline-none"
                    >
                        <div className="text-right hidden sm:block">
                            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{displayName}</p>
                            <p className="text-xs text-slate-400">{displayRole}</p>
                        </div>
                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-green-100 to-emerald-200 flex items-center justify-center border-2 border-white dark:border-slate-700 shadow-sm overflow-hidden text-green-700">
                            <span className="font-bold text-sm">{displayInitials}</span>
                        </div>
                    </button>

                    {/* Dropdown Menu */}
                    {isDropdownOpen && (
                        <>
                            <div
                                className="fixed inset-0 z-40"
                                onClick={() => setIsDropdownOpen(false)}
                            />
                            <div className="absolute right-0 top-full mt-2 w-72 bg-surface dark:bg-dark-surface rounded-2xl shadow-card border border-slate-100 dark:border-dark-border overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                                {/* Header */}
                                <div className="p-4 border-b border-slate-50 dark:border-dark-border flex items-center gap-4">
                                    <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-green-100 to-emerald-200 flex items-center justify-center text-green-700 font-bold text-lg">
                                        {displayInitials}
                                    </div>
                                    <div className="overflow-hidden">
                                        <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm truncate">{displayName}</h4>
                                        <p className="text-xs text-slate-400 truncate">{displayEmail}</p>
                                    </div>
                                </div>

                                {/* Menu Items */}
                                <div className="p-2">
                                    <button className="flex items-center gap-3 w-full px-4 py-3 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-primary dark:hover:text-green-400 rounded-xl transition-all text-sm font-medium">
                                        <Icons.User size={18} />
                                        Profil Ayarları
                                    </button>
                                    <button
                                        onClick={toggleTheme}
                                        className="flex items-center gap-3 w-full px-4 py-3 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-primary dark:hover:text-green-400 rounded-xl transition-all text-sm font-medium"
                                    >
                                        {theme === 'light' ? <Icons.Moon size={18} /> : <Icons.Sun size={18} />}
                                        {theme === 'light' ? 'Koyu Mod\'a Geç' : 'Aydınlık Mod\'a Geç'}
                                    </button>
                                    <div className="h-px bg-slate-50 dark:bg-dark-border my-1" />
                                    <button
                                        onClick={signOut}
                                        className="flex items-center gap-3 w-full px-4 py-3 text-slate-600 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-500 rounded-xl transition-all text-sm font-medium"
                                    >
                                        <Icons.LogOut size={18} />
                                        Çıkış Yap
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </header>
    );
}
