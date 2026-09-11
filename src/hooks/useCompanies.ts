import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export interface Company {
    id: string;
    name: string;
    sector?: string;
    production_unit?: string;
}

export function useCompanies() {
    const { user } = useAuth();
    const [companies, setCompanies] = useState<Company[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchCompanies = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        const { data } = await supabase
            .from('companies')
            .select('*')
            .eq('consultant_id', user.id);
        setCompanies(data || []);
        setLoading(false);
    }, [user]);

    useEffect(() => {
        fetchCompanies();
    }, [fetchCompanies]);

    return { companies, loading, refetch: fetchCompanies };
}
