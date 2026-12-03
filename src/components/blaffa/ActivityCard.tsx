'use client';

import React from 'react';
import { IconIn, IconOut, appLabel, shortDate, spaced, txState } from './ui';

export interface ActivityTx {
  amount?: number | string | null; type_trans: string; status: string; created_at: string;
  app?: { name?: string; public_name?: string } | null; total_crypto?: string | number; crypto?: { symbol?: string; logo?: string } | null;
}

function statusOf(status: string): { label: string; cls: string } {
  const s = status.toLowerCase();
  if (txState(s) === 'ok') return { label: 'Réussi', cls: 'ok' };
  if (txState(s) === 'pending') return { label: 'En cours', cls: 'at' };
  if (s === 'expired' || s === 'timeout') return { label: 'Expiré', cls: 'ex' };
  if (s.startsWith('cancel')) return { label: 'Annulé', cls: 'ex' };
  return { label: 'Échoué', cls: 'ko' };
}

export default function ActivityCard({ tx, onClick }: { tx: ActivityTx; onClick?: () => void }) {
  const incoming = tx.type_trans === 'deposit' || tx.type_trans === 'buy';
  const st = statusOf(tx.status || '');
  const title = tx.crypto ? (tx.type_trans === 'buy' ? 'Achat' : 'Vente') : incoming ? 'Dépôt' : 'Retrait';
  const where = tx.crypto?.symbol || appLabel(tx.app);
  const dead = st.cls === 'ex' || st.cls === 'ko';
  return (
    <button type="button" className="bx-it bx-press" onClick={onClick}>
      <span className="lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {tx.crypto?.logo ? <img src={tx.crypto.logo} alt="" /> : incoming ? <IconIn /> : <IconOut />}
      </span>
      <span className="mid">
        <span className="l1">{title} {where && <span className="pf">{where}</span>}</span>
        <span className="l2 block">{shortDate(tx.created_at)}</span>
      </span>
      <span className="rt">
        <span className={`am block ${dead ? '' : incoming ? 'in' : 'out'}`}>
          {tx.crypto ? `${tx.total_crypto ?? ''} ${tx.crypto.symbol ?? ''}` : `${incoming && !dead ? '+' : ''}${spaced(tx.amount)} FCFA`}
        </span>
        <span className={`st ${st.cls}`}>{st.label}</span>
      </span>
    </button>
  );
}
