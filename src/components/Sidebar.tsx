import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Database, FileText, ChevronRight, Building2, Shield, LogOut, Factory, Leaf, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getUserDisplay } from '../utils/userDisplay';

interface SidebarProps {
    isOpen?: boolean;
    onClose?: () => void;
}

export default function Sidebar({ isOpen = false, onClose }: SidebarProps) {
    const { role, user, fullName, signOut } = useAuth();
    const { name: displayName, initials: displayInitials } = getUserDisplay(fullName, user?.email);
    const location = useLocation();

    const [expandedMenu, setExpandedMenu] = useState<string | null>('reports');

    const menuItems = [
        { path: '/', label: 'Genel Bakış', icon: LayoutDashboard },
        { path: '/entry', label: 'Emisyon Girişi', icon: Database },
        { path: '/entry/production', label: 'Üretim Verisi', icon: Factory },
        { path: '/companies', label: 'Şirketler', icon: Building2 },
        {
            id: 'reports',
            label: 'Raporlar',
            icon: FileText,
            children: [
                { path: '/reports', label: 'Genel Emisyonlar' },
                { path: '/reports/skdm', label: 'SKDM Raporu' },
            ]
        },
    ];

    if ((role as string) === 'admin') {
        menuItems.push({ path: '/admin', label: 'Yönetici Paneli', icon: Shield });
    }

    const toggleMenu = (menuId: string) => {
        setExpandedMenu(expandedMenu === menuId ? null : menuId);
    };

    const handleLinkClick = () => {
        if (onClose) onClose();
    };

    return (
        <aside className={`w-72 bg-white dark:bg-dark-surface border-r border-slate-100 dark:border-dark-border flex flex-col h-screen fixed left-0 top-0 z-30 transition-transform duration-300 ${isOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
            {/* Logo Area */}
            <div className="h-20 flex items-center justify-between px-8 border-b border-slate-50 dark:border-dark-border/50">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-green-600 to-emerald-400 rounded-xl flex items-center justify-center text-white shadow-lg shadow-green-500/20">
                        <Leaf size={22} fill="currentColor" className="text-white" />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 tracking-tight leading-none">Carbon<span className="text-primary dark:text-green-400">Nexus</span></h2>
                        <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tracking-widest uppercase mt-0.5">Sustainability OS</p>
                    </div>
                </div>
                {/* Close button - only visible on mobile */}
                <button
                    onClick={onClose}
                    className="lg:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 transition-colors"
                >
                    <X size={20} />
                </button>
            </div>

            {/* Navigation */}
            <nav className="flex-1 px-4 py-8 space-y-2 overflow-y-auto">
                {menuItems.map((item: any) => {
                    if (item.children) {
                        const isExpanded = expandedMenu === item.id;
                        const isChildActive = item.children.some((child: any) => location.pathname === child.path);
                        const ParentIcon = item.icon;

                        return (
                            <div key={item.id}>
                                <button
                                    onClick={() => toggleMenu(item.id)}
                                    className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-xl transition-all duration-200 group relative justify-between ${isChildActive
                                        ? 'text-primary dark:text-green-400 font-semibold bg-slate-50 dark:bg-slate-800/50'
                                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-primary dark:hover:text-green-400'
                                        }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <ParentIcon size={20} className={`transition-transform duration-200 ${isChildActive ? 'scale-110' : 'group-hover:scale-110'}`} />
                                        <span className="text-sm">{item.label}</span>
                                    </div>
                                    <ChevronRight size={16} className={`transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`} />
                                </button>

                                <div className={`overflow-hidden transition-all duration-300 ${isExpanded ? 'max-h-48 opacity-100 mt-1' : 'max-h-0 opacity-0'}`}>
                                    {item.children.map((child: any) => {
                                        const isChildSelected = location.pathname === child.path;
                                        return (
                                            <Link
                                                key={child.path}
                                                to={child.path}
                                                onClick={handleLinkClick}
                                                className={`flex items-center gap-2 pl-12 pr-4 py-2.5 rounded-lg text-sm transition-all duration-200 mb-1 ${isChildSelected
                                                    ? 'text-primary dark:text-green-400 bg-primary/5 dark:bg-green-400/10 font-medium'
                                                    : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                                                    }`}
                                            >
                                                <div className={`w-1.5 h-1.5 rounded-full ${isChildSelected ? 'bg-primary dark:bg-green-400' : 'bg-slate-300 dark:bg-slate-600'}`} />
                                                {child.label}
                                            </Link>
                                        )
                                    })}
                                </div>
                            </div>
                        );
                    }

                    const isActive = location.pathname === item.path;
                    return (
                        <Link
                            key={item.path}
                            to={item.path}
                            onClick={handleLinkClick}
                            className={`flex items-center gap-3 px-4 py-3.5 rounded-xl transition-all duration-200 group relative ${isActive
                                ? 'bg-primary text-white shadow-lg shadow-green-900/10'
                                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-primary dark:hover:text-green-400'
                                }`}
                        >
                            <item.icon size={20} className={`transition-transform duration-200 ${isActive ? 'scale-110' : 'group-hover:scale-110'}`} />
                            <span className="font-medium text-sm">{item.label}</span>
                        </Link>
                    );
                })}
            </nav>

            {/* User Profile / Footer */}
            <div className="p-4 m-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-dark-border">
                <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 shrink-0 rounded-full bg-gradient-to-tr from-green-100 to-emerald-200 flex items-center justify-center text-green-700 font-bold text-sm">
                        {displayInitials}
                    </div>
                    <div className="overflow-hidden">
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate" title={user?.email}>{displayName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">{role === 'consultant' ? 'Danışman' : role}</p>
                    </div>
                </div>
                <button
                    onClick={signOut}
                    className="w-full flex items-center justify-center gap-2 text-red-500 hover:text-white hover:bg-red-500 py-2.5 rounded-xl transition-all text-sm font-medium dark:hover:bg-red-500/90"
                >
                    <LogOut size={16} />
                    Oturumu Kapat
                </button>
            </div>
        </aside>
    );
}
