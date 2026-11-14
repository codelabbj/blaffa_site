'use client';

import { useTheme } from '@/components/ThemeProvider';
import CryptoSelectionGrid from '@/components/CryptoSelectionGrid';

export default function SellCryptoPage() {
    const { theme } = useTheme();
    return (
        <div className="min-h-screen bg-[var(--soft-bg)] text-[var(--ink)]">
            <CryptoSelectionGrid mode="sale" title="Vente" />
        </div>
    );
}
