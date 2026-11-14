'use client';

import React, { useEffect, useState } from "react";
import api from "@/lib/axios";
import { useTheme } from "@/components/ThemeProvider";
import { getCache, setCache, CACHE_KEYS } from "@/lib/cache";
import { Coins, Network } from 'lucide-react';
import { Card, EmptyState, FlowProgress, LogoBox, Notice, OptionRow, PageHeader, PrimaryButton, StepTitle, formatXof } from '@/components/ui/kit';
import CryptoTransactionForm from '@/components/CryptoTransactionForm';
import {
  bootstrapCryptoEssentials,
  filterBuyCryptos,
  filterSaleCryptos,
  filterCryptoNetworksForCrypto,
  getCachedBuyCryptos,
  getCachedSaleCryptos,
} from '@/lib/crypto-data';

interface Cryptocurrency {
    id: number;
    public_amount: number;
    created_at: string;
    updated_at: string;
    logo: string;
    code: string;
    name: string;
    amount: string;
    symbol: string;
    buy_price?: number | string;
    sale_price?: number | string;
    active_for_buy?: boolean;
    active_for_sale?: boolean;
    enable?: boolean;
    is_active?: boolean;
}

interface Network {
    id: string;
    name: string;
    public_name: string;
    country_code?: string;
    indication?: string;
    image?: string;
}

interface CryptoNetwork {
    id: number;
    name: string;
    symbol: string;
    logo: string;
    is_active: boolean;
    address?: string;
    fee?: string | number;
    crypto: {
        id: number;
        name: string;
    };
}

interface CryptoSelectionGridProps {
    mode: 'buy' | 'sale';
    title: string;
}

export default function CryptoSelectionGrid({ mode, title }: CryptoSelectionGridProps) {
    const { theme } = useTheme();
    const readCachedCryptos = () =>
      mode === 'buy'
        ? getCachedBuyCryptos<Cryptocurrency>()
        : getCachedSaleCryptos<Cryptocurrency>();

    const [cryptos, setCryptos] = useState<Cryptocurrency[]>(readCachedCryptos);
    const [networks, setNetworks] = useState<Network[]>(() => getCache<Network[]>(CACHE_KEYS.PAYMENT_NETWORKS) || []);
    const [cryptoNetworks, setCryptoNetworks] = useState<CryptoNetwork[]>(() => getCache<CryptoNetwork[]>(CACHE_KEYS.CRYPTO_NETWORKS) || []);
    const [loading, setLoading] = useState(() => cryptos.length === 0);
    const [error, setError] = useState<string | null>(null);
    const [selectedCrypto, setSelectedCrypto] = useState<Cryptocurrency | null>(null);
    const [selectedCryptoNetwork, setSelectedCryptoNetwork] = useState<CryptoNetwork | null>(null);
    const [step, setStep] = useState<'crypto' | 'crypto-network' | 'details'>('crypto');

    const syncFromCache = () => {
      const cachedCryptos = readCachedCryptos();
      if (cachedCryptos.length) setCryptos(cachedCryptos);
      const cachedPayment = getCache<Network[]>(CACHE_KEYS.PAYMENT_NETWORKS);
      if (cachedPayment?.length) setNetworks(cachedPayment);
    };

    useEffect(() => {
      syncFromCache();
      bootstrapCryptoEssentials().then(syncFromCache).finally(() => setLoading(false));
    }, [mode]);

    const handleCryptoSelect = async (crypto: Cryptocurrency) => {
        const token = localStorage.getItem('accessToken');
        if (!token) {
            window.location.href = '/login';
            return;
        }
        setSelectedCrypto(crypto);

        const cachedAll = getCache<CryptoNetwork[]>(CACHE_KEYS.CRYPTO_NETWORKS) || [];
        const filtered = filterCryptoNetworksForCrypto<CryptoNetwork>(cachedAll, crypto.id);
        if (filtered.length > 0) {
            setCryptoNetworks(filtered);
            setStep('crypto-network');
            return;
        }

        setLoading(true);
        try {
            const response = await api.get('/betpay/crypto-network/');
            const allNetworks = Array.isArray(response.data.results) ? response.data.results : (Array.isArray(response.data) ? response.data : []);
            setCache(CACHE_KEYS.CRYPTO_NETWORKS, allNetworks);
            const next = filterCryptoNetworksForCrypto<CryptoNetwork>(allNetworks, crypto.id);
            setCryptoNetworks(next);
            setStep('crypto-network');
        } catch (err) {
            console.error("Failed to fetch crypto networks", err);
        } finally {
            setLoading(false);
        }
    };

    const handleCryptoNetworkSelect = (network: CryptoNetwork) => {
        setSelectedCryptoNetwork(network);
        setStep('details');
    };

    const handleBack = () => {
        if (step === 'details') {
            setStep('crypto-network');
            setSelectedCryptoNetwork(null);
        } else if (step === 'crypto-network') {
            setStep('crypto');
            setSelectedCrypto(null);
            setCryptoNetworks([]);
        } else {
            window.history.back();
        }
    };

    if (step === 'details' && selectedCrypto && selectedCryptoNetwork) {
        return (
            <div className="w-full px-5 pb-16 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
                <CryptoTransactionForm
                    isVerified={true}
                    crypto={selectedCrypto}
                    typeTrans={mode}
                    selectedCryptoNetwork={selectedCryptoNetwork}
                    paymentNetworks={networks}
                    onBack={handleBack}
                />
            </div>
        );
    }

    if (step === 'crypto-network' && selectedCrypto) {
        return (
            <div className="w-full">
                <PageHeader title={title === 'Vente' ? 'Vendre de la crypto' : 'Acheter de la crypto'} onBack={handleBack} />
                <FlowProgress step={2} total={3} label="Réseau" />
                <div className="px-5 pb-16 pt-2 animate-in fade-in slide-in-from-right-4 duration-300">
                    <StepTitle title="Réseau blockchain" hint={<>Pour {selectedCrypto.name}.</>} />
                    {cryptoNetworks.length > 0 ? (
                        <Card className="overflow-hidden divide-y divide-[var(--soft-line)]">
                            {cryptoNetworks.map((network, i) => (
                                <OptionRow
                                    key={network.id}
                                    index={i}
                                    leading={<LogoBox src={network.logo} size={44} fallback={<span className="text-[11px] font-bold text-[var(--ink-3)]">{network.symbol}</span>} />}
                                    title={network.name}
                                    subtitle={<>{network.symbol}{network.fee ? <> · Frais : {network.fee}</> : null}</>}
                                    onClick={() => handleCryptoNetworkSelect(network)}
                                />
                            ))}
                        </Card>
                    ) : (
                        <Card>
                            <EmptyState
                                icon={<Network className="h-7 w-7" />}
                                title="Aucun réseau disponible"
                                text="Cette crypto n'a pas encore de réseau actif."
                                action={<PrimaryButton className="h-11 px-6" variant="soft" onClick={handleBack}>Retour</PrimaryButton>}
                            />
                        </Card>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="w-full">
            <PageHeader title={title === 'Vente' ? 'Vendre de la crypto' : 'Acheter de la crypto'} />
            <FlowProgress step={1} total={3} label="Crypto" />
            <div className="px-5 pb-16 pt-2">
                <StepTitle title="Choisissez une crypto" hint={title === 'Vente' ? 'Prix de rachat en FCFA.' : 'Prix de vente en FCFA.'} />
                {loading ? (
                    <div className="grid grid-cols-2 gap-3">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <div key={i} className="h-[150px] rounded-[22px] skeleton-shimmer" style={{ ['--shimmer-delay' as any]: `${i * 0.1}s` }} />
                        ))}
                    </div>
                ) : error ? (
                    <Notice tone="bad">{error}</Notice>
                ) : cryptos.length === 0 ? (
                    <Card><EmptyState icon={<Coins className="h-7 w-7" />} title="Aucune crypto disponible" text="Revenez un peu plus tard." /></Card>
                ) : (
                    <div className="grid grid-cols-2 gap-3">
                        {cryptos.map((crypto, i) => (
                            <button
                                key={crypto.id}
                                type="button"
                                onClick={() => handleCryptoSelect(crypto)}
                                className="soft-press flex flex-col items-center gap-2 rounded-[22px] border border-[var(--soft-line)] bg-[var(--soft-surface)] px-3 pb-4 pt-5 shadow-[var(--soft-shadow)] animate-soft-rise"
                                style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
                            >
                                <img src={crypto.logo} alt={crypto.name} className="h-12 w-12 rounded-full object-contain" />
                                <span className="text-[14px] font-semibold text-[var(--ink)]">{crypto.name}</span>
                                <span className="rounded-full bg-[var(--info-tint)] px-2.5 py-0.5 text-[12.5px] font-semibold tabular-nums text-[var(--info)]">
                                    {formatXof(parseInt(((mode === 'buy' ? crypto.buy_price : crypto.sale_price) || 0).toString()))}
                                </span>
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
