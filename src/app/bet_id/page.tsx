'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getCache, CACHE_KEYS } from '@/lib/cache';
import { fetchSavedIds } from '@/lib/transaction-data';
import { BetIdStep, type SavedId } from '@/components/blaffa/FlowSteps';

function BetIdContent() {
  const router = useRouter();
  const params = useSearchParams();
  const withdraw = params.get('origin') === 'withdraw';
  const id = params.get('platform_id') || '';
  const name = params.get('platform') || 'Plateforme';
  const [ids, setIds] = useState<SavedId[]>(() => getCache<SavedId[]>(CACHE_KEYS.SAVED_IDS) || []);
  useEffect(() => { fetchSavedIds(true).then((r) => setIds(r as unknown as SavedId[])).catch(() => undefined); }, []);
  const target = withdraw ? '/withdraw' : '/deposit';
  return (
    <BetIdStep flow={withdraw ? 'Retrait' : 'Dépôt'} platform={{ id, name, public_name: name }} savedIds={ids} onSavedIds={setIds}
      onBack={() => router.back()} onSelect={() => router.push(target)} />
  );
}

export default function BetIdsPage() {
  return <Suspense fallback={<div className="bx" />}><BetIdContent /></Suspense>;
}
