import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
    label: string;
    value: string | number;
    subValue?: string;
    icon: LucideIcon;
    color: 'green' | 'blue' | 'amber'; // Restricted to theme colors
}

export default function StatCard({ label, value, subValue, icon: Icon, color }: StatCardProps) {

    const colorStyles = {
        green: 'bg-green-50 text-green-600',
        blue: 'bg-blue-50 text-blue-600',
        amber: 'bg-amber-50 text-amber-600',
    };

    return (
        <div className="min-w-0 bg-surface dark:bg-dark-surface p-6 rounded-2xl shadow-card border border-slate-100 dark:border-dark-border group hover:shadow-lg transition-all duration-300">
            <div className="flex items-start justify-between gap-3 mb-2">
                <p className="min-w-0 text-slate-500 dark:text-slate-400 text-sm font-medium">{label}</p>
                <div className={`shrink-0 p-3 rounded-xl ${colorStyles[color]} dark:bg-opacity-20 group-hover:scale-110 transition-transform duration-300`}>
                    <Icon size={24} />
                </div>
            </div>
            {/* The value has its own full-width row, so a long number can never push the icon */}
            <h3 className="flex flex-wrap items-baseline gap-x-1 text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                <span className="min-w-0 break-words">{value}</span>
                {subValue && <span className="text-sm font-normal text-slate-400">{subValue}</span>}
            </h3>
        </div>
    );
}
