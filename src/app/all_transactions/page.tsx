'use client'

import { useState, useEffect, useCallback, useRef } from 'react';
import { RotateCw, AlertTriangle, Receipt } from 'lucide-react';
import { useRouter } from 'next/navigation';
import axios from 'axios'
import api from '@/lib/axios';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import { subscribeRealtimeEvents } from '@/lib/realtime-events';
import { Card, EmptyState, PageHeader, PrimaryButton, Screen, TransactionRow, TransactionRowSkeleton } from '@/components/ui/kit';

type Transaction = {
  id: string;
  amount: number;
  reference: string;
  type_trans: string;
  status: string;
  created_at: string;
  phone_number: string;
  transaction_reference: string | null;
  error_message: string | null;
  net_payable_amount: number | null;
  app: {
    id: string;
    name: string;
    public_name: string;
  };
  network: {
    id: number;
    name: string;
    public_name: string;
  };
};

type ApiResponse = {
  count: number;
  next: string | null;
  previous: string | null;
  results: Array<{
    id: string;
    user: string;
    created_at: string;
    transaction: Transaction;
  }>;
};

export default function AllTransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    const cached = getCache<any[]>(CACHE_KEYS.RECENT_TRANSACTIONS);
    if (!cached) return [];
    return cached.map(item => item.transaction || item);
  });
  const [loading, setLoading] = useState(() => !getCache(CACHE_KEYS.RECENT_TRANSACTIONS));
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const observerRef = useRef<IntersectionObserver | null>(null);
  // const lastTransactionRef = useRef<HTMLDivElement | null>(null);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'all' | 'deposit' | 'withdrawal'>('all');
  const [tempCategory, setTempCategory] = useState<'all' | 'deposit' | 'withdrawal'>('all');
  const [activeStatus, setActiveStatus] = useState<string>('all');
  const [tempStatus, setTempStatus] = useState<string>('all');
  const router = useRouter();

  // Add this near the top of your component, after the state declarations

  // Fetch transactions from API
  const fetchTransactions = useCallback(async (pageNumber: number, category: string = 'all', statusFilter: string = activeStatus) => {
    const hasCachedData = transactions.length > 0 || !!getCache(CACHE_KEYS.RECENT_TRANSACTIONS);
    if (pageNumber === 1 && !hasCachedData) setLoading(true);
    else if (pageNumber > 1) setLoading(true);

    try {
      const token = localStorage.getItem('accessToken');
      if (!token) {
        setLoading(false);
        setTransactions([]);
        setHasMore(false);
        return;
      }

      let apiUrl = pageNumber === 1 ? '/blaffa/historic' : `/blaffa/historic?page=${pageNumber}`;
      if (category === 'deposit') apiUrl += `${apiUrl.includes('?') ? '&' : '?'}type=deposit`;
      if (category === 'withdrawal') apiUrl += `${apiUrl.includes('?') ? '&' : '?'}type=withdrawal`;

      if (statusFilter !== 'all') {
        const apiStatusMap: Record<string, string> = {
          'success': 'completed',
          'en attente': 'pending',
          'echec': 'failed'
        };
        const statusToFetch = apiStatusMap[statusFilter.toLowerCase()] || statusFilter;
        apiUrl += `${apiUrl.includes('?') ? '&' : '?'}status=${statusToFetch}`;
      }

      const response = await api.get(apiUrl);

      const data: ApiResponse = response.data;

      const newTransactions = (data.results || [])
        .map((item) => {
          const tx = { ...(item.transaction || item) } as Transaction;
          if (tx.net_payable_amount == null && (tx as Record<string, unknown>).net_payable_amout != null) {
            tx.net_payable_amount = (tx as Record<string, unknown>).net_payable_amout as number;
          }
          return tx;
        })
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      setTransactions(prev => pageNumber === 1 ? newTransactions : [...prev, ...newTransactions]);
      if (pageNumber === 1 && category === 'all' && statusFilter === 'all') {
        setCache(CACHE_KEYS.RECENT_TRANSACTIONS, data.results);
      }
      setHasMore(!!data.next);
      setError(null);
    } catch (err) {
      console.error('Error in fetchTransactions:', err);

      if (axios.isAxiosError(err) && err.response?.status === 404 && pageNumber > 1) {
        setHasMore(false);
        setError(null);
        return;
      }

      if (pageNumber === 1 && hasCachedData) {
        setError(null);
        return;
      }

      let errorMessage = 'Failed to load transactions';
      if (axios.isAxiosError(err)) {
        errorMessage = err.response?.data?.message || err.message;
      } else if (err instanceof Error) {
        errorMessage = err.message;
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [activeStatus, transactions.length]);

  const lastTransactionElement = useCallback((node: HTMLDivElement | null) => {
    if (loading || !hasMore || !node) return;

    if (observerRef.current) observerRef.current.disconnect();

    observerRef.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore && !loading) {
        setPage(prevPage => prevPage + 1);
      }
    });

    observerRef.current.observe(node);
  }, [loading, hasMore]);

  useEffect(() => {
    if (page > 1) {
      fetchTransactions(page, activeCategory);
    }
  }, [page, activeCategory, fetchTransactions]);

  useEffect(() => {
    setPage(1);
    fetchTransactions(1, activeCategory);
  }, [activeCategory, activeStatus, fetchTransactions]);

  useEffect(() => {
    const unsubscribe = subscribeRealtimeEvents((event) => {
      if (event.kind !== 'transaction') return;
      const tx = event.transaction as Transaction;
      setTransactions((prev) => {
        const idx = prev.findIndex((item) => item.id === tx.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...tx };
          return next;
        }
        return [tx, ...prev];
      });
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, []);

  const handleRefresh = () => {
    setPage(1);
    fetchTransactions(1, activeCategory);
  };

  const categories: { label: string; value: 'all' | 'deposit' | 'withdrawal' }[] = [
    { label: 'Tout', value: 'all' },
    { label: 'Dépôts', value: 'deposit' },
    { label: 'Retraits', value: 'withdrawal' },
  ];
  const statuses = [
    { label: 'Tous', value: 'all' },
    { label: 'Réussis', value: 'success' },
    { label: 'En cours', value: 'En attente' },
    { label: 'Échoués', value: 'Echec' },
  ];

  // Regroupement par jour
  const groups: { key: string; label: string; items: { tx: Transaction; index: number }[] }[] = [];
  transactions.forEach((tx, index) => {
    const d = new Date(tx.created_at);
    const key = d.toDateString();
    const today = new Date();
    const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
    const label = key === today.toDateString() ? "Aujourd'hui" : key === yesterday.toDateString() ? 'Hier'
      : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    let g = groups.find((x) => x.key === key);
    if (!g) { g = { key, label, items: [] }; groups.push(g); }
    g.items.push({ tx, index });
  });

  return (
    <Screen className="pb-24">
      <PageHeader
        large
        hideBack
        title="Historique"
        subtitle="Tous vos dépôts et retraits"
        right={
          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Actualiser"
            className="soft-press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--soft-surface)] text-[var(--ink-2)] shadow-[var(--soft-shadow)]"
          >
            <RotateCw className={`h-[18px] w-[18px] ${isRefreshing || (loading && page === 1) ? 'animate-spin' : ''}`} />
          </button>
        }
      />

      <div className="px-5">
        {/* Type — contrôle segmenté */}
        <div className="relative grid grid-cols-3 rounded-2xl bg-[var(--soft-muted)] p-1">
          <span
            aria-hidden
            className="absolute bottom-1 top-1 rounded-xl bg-[var(--soft-surface)] shadow-[var(--soft-shadow)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: 'calc((100% - 0.5rem) / 3)',
              left: '0.25rem',
              transform: `translateX(${categories.findIndex((c) => c.value === activeCategory) * 100}%)`,
            }}
          />
          {categories.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => { setTempCategory(c.value); setActiveCategory(c.value); }}
              className={`relative z-10 py-2 text-[14px] font-semibold transition-colors ${activeCategory === c.value ? 'text-[var(--ink)]' : 'text-[var(--ink-3)]'}`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Statut — puces */}
        <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {statuses.map((st) => {
            const on = activeStatus === st.value;
            return (
              <button
                key={st.value}
                type="button"
                onClick={() => { setTempStatus(st.value); setActiveStatus(st.value); }}
                className={`soft-press shrink-0 rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors ${on
                  ? 'border-transparent bg-[#1f4e9c] text-white'
                  : 'border-[var(--soft-line)] bg-[var(--soft-surface)] text-[var(--ink-2)]'}`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        <div className="mt-5 space-y-5">
          {error ? (
            <Card>
              <EmptyState
                icon={<AlertTriangle className="h-7 w-7" />}
                title="Impossible de charger l'historique"
                text="Vérifiez votre connexion puis réessayez."
                action={<PrimaryButton className="h-11 px-6" onClick={handleRefresh}>Réessayer</PrimaryButton>}
              />
            </Card>
          ) : loading && page === 1 && transactions.length === 0 ? (
            <Card className="overflow-hidden"><TransactionRowSkeleton count={6} /></Card>
          ) : transactions.length === 0 ? (
            <Card>
              <EmptyState icon={<Receipt className="h-7 w-7" />} title="Aucune transaction" text="Aucune opération ne correspond à ce filtre." />
            </Card>
          ) : (
            groups.map((g) => (
              <section key={g.key}>
                <p className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-wide text-[var(--ink-3)]">{g.label}</p>
                <Card className="overflow-hidden">
                  <div className="divide-y divide-[var(--soft-line)]">
                    {g.items.map(({ tx, index }) => (
                      <div key={tx.id} ref={index === transactions.length - 1 ? lastTransactionElement : null}>
                        <TransactionRow tx={tx as any} index={index % 10} onClick={() => router.push(`/transaction/detail?id=${tx.id}`)} />
                      </div>
                    ))}
                  </div>
                </Card>
              </section>
            ))
          )}
          {loading && hasMore && page > 1 && (
            <Card className="overflow-hidden"><TransactionRowSkeleton count={2} /></Card>
          )}
        </div>
      </div>
    </Screen>
  );
}
