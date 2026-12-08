'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import TelegramFollow from '@/components/blaffa/TelegramFollow';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/axios';
import { getCache, CACHE_KEYS } from '@/lib/cache';
import { fetchSettings } from '@/lib/blaffa-api';
import { subscribeRealtimeEvents } from '@/lib/realtime-events';
import {
  AppLike, BxHeader, BxScreen, Bt, IconBang, IconCheck, IconClock, MHd, Mx, NetLike, Press, apiErrorText, appLabel, appTile,
  copyText, mmss, netKey, netLabel, netStyle, netTile, payDeadline, receiptDate, spaced, spacedPhone, txState, useCountdown,
} from './ui';
import PayScreen from './PayScreen';
import ChatSheet from './ChatSheet';
import { formatWhatsAppLink } from '@/lib/link-utils';

export interface Tx {
  id: string; amount: number; reference: string; type_trans: string; status: string; created_at: string;
  seconds_left?: number | null; phone_number?: string; user_app_id?: string | null; withdriwal_code?: string | null;
  error_message?: string | null; ussd_code?: string | null; transaction_link?: string | null; payment_phone?: string | null; api?: string | null;
  app?: AppLike | null; network?: (NetLike & { tape_code?: string | null; ussd_code?: string | null; payment_by_ussd_code?: boolean; payment_by_link?: boolean }) | null;
  total_crypto?: string | number; wallet_link?: string | null; hash?: string | null;
  crypto?: { name: string; symbol: string; logo?: string } | null;
}
type HistoricItem = { id: string; transaction?: Tx };

export const CLAIM_STORAGE_KEY = 'blaffa_chatbot_prefill';

function cachedTx(id: string | null): Tx | null {
  if (!id) return null;
  const items = getCache<HistoricItem[]>(CACHE_KEYS.RECENT_TRANSACTIONS);
  if (!Array.isArray(items)) return null;
  return items.find((i) => i.transaction && (String(i.transaction.id) === id || i.transaction.reference === id))?.transaction || null;
}

function Row({ icon, label, value, mono, copy }: { icon: React.ReactNode; label: string; value: React.ReactNode; mono?: boolean; copy?: string | null }) {
  const [done, setDone] = useState(false);
  return (
    <div className="rw">
      {icon}
      <div className="lb">{label}</div>
      <div className={`vl ${mono ? 'mono' : ''}`}>{value || '—'}</div>
      {copy && (
        <button type="button" aria-label="Copier" className="cp"
          onClick={async () => { if (await copyText(copy)) { setDone(true); setTimeout(() => setDone(false), 2000); } }}>{done ? '✓' : '⧉'}</button>
      )}
    </div>
  );
}
const Ic = ({ children }: { children: React.ReactNode }) => <div className="ic n">{children}</div>;

function WRow({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return <div className="rw"><span className="l">{label}</span><span className={`v ${mono ? 'mono' : ''}`}>{value || '—'}</span></div>;
}

function Content() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get('id');
  const [tx, setTx] = useState<Tx | null>(() => cachedTx(id));
  const [full, setFull] = useState(false);
  const [missing, setMissing] = useState(false);
  const [paying, setPaying] = useState(params.get('pay') === '1');
  const isNew = params.get('new') === '1';
  const [deadline, setDeadline] = useState<number | null>(() => payDeadline(cachedTx(id)));
  const left = useCountdown(deadline);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [claim, setClaim] = useState<string | null>(null);
  const [choice, setChoice] = useState<{ message: string; ai: boolean; wa: string } | null>(null);

  const load = useCallback(async (): Promise<void> => {
    if (!id) return setMissing(true);
    for (const path of [`/blaffa/transaction/${id}`, `/blaffa/historic/${id}`]) {
      try {
        const { data } = await api.get(path);
        const found: Tx = data?.transaction || data;
        if (found?.reference) {
          setTx(found);
          setFull(true);
          setMissing(false);
          setDeadline(payDeadline(found));
          return;
        }
      } catch { /* essai suivant */ }
    }
    setTx((prev) => { if (!prev) setMissing(true); return prev; });
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const type = (tx?.type_trans || '').toLowerCase();
  const isWithdrawal = ['withdrawal', 'coupon_withdrawal', 'reward', 'disbursements'].includes(type);
  const isDeposit = type === 'deposit' || type === 'buy';
  const raw = txState(tx?.status);
  const status = (tx?.status || '').toLowerCase();
  // Règle des 5 minutes : à 00:00, un dépôt non payé est échoué.
  const timedOut = isDeposit && raw === 'pending' && left === 0;
  const state = timedOut ? 'failed' : raw;

  // Suivi automatique — y compris après 00:00, au cas où le paiement arrive en retard.
  const watch = raw === 'pending' || status === 'expired';
  useEffect(() => {
    if (!watch) return;
    const timer = setInterval(load, timedOut || status === 'expired' ? 15000 : 5000);
    return () => clearInterval(timer);
  }, [watch, timedOut, status, load]);
  useEffect(() => subscribeRealtimeEvents((e) => {
    if (e.kind === 'transaction' && String((e.transaction as { id?: unknown }).id) === String(id)) load();
  }), [id, load]);
  useEffect(() => { if (full && state !== 'pending') setPaying(false); }, [full, state]);
  // Bottom sheet de paiement ouvert : le bouton « retour » (Android / navigateur) le ferme et laisse sur le détail.
  const sheetOpen = paying && isDeposit && state === 'pending';
  useEffect(() => {
    if (!sheetOpen) return;
    window.history.pushState({ ...(window.history.state || {}), paysheet: 1 }, '');
    const onPop = () => setPaying(false);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (window.history.state?.paysheet) window.history.back();
    };
  }, [sheetOpen]);

  const cancel = async () => {
    if (!tx || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/blaffa/cancel-transaction', { reference: tx.reference });
      setPaying(false);
      await load();
    } catch (e) {
      setError(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const kind = type === 'buy' ? 'Achat' : type === 'sale' ? 'Vente' : isWithdrawal ? 'Retrait' : 'Dépôt';

  const openClaim = async () => {
    if (!tx) return;
    const profile = getCache<{ first_name?: string; last_name?: string }>(CACHE_KEYS.USER_PROFILE);
    const who = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ');
    const message = [
      `Bonjour${who ? `, moi c'est ${who}` : ''}, j'ai besoin d'aide concernant mon ${kind.toLowerCase()}.`,
      `Référence: ${tx.reference}`,
      `Date: ${receiptDate(tx.created_at)}`,
      `Montant: ${spaced(tx.amount)} XOF`,
      `Réseau: ${netLabel(tx.network) || 'N/A'}`,
      `Téléphone: ${tx.phone_number || 'N/A'}`,
      `ID joueur: ${tx.user_app_id || 'N/A'}`,
    ].join('\n');
    const settings = (await fetchSettings().catch(() => null)) as {
      use_chatbot?: boolean; use_whatsapp?: boolean; whatsapp_phone?: string; whatsapp_phone_indi?: string;
    } | null;
    const ai = Boolean(settings?.use_chatbot);
    const wa = settings?.use_whatsapp && settings.whatsapp_phone
      ? `${formatWhatsAppLink(settings.whatsapp_phone_indi || '', settings.whatsapp_phone)}?text=${encodeURIComponent(message)}` : '';
    // L'utilisateur choisit : Assistance IA (recommandé) ou WhatsApp — même message pré-rempli.
    if (ai || wa) setChoice({ message, ai, wa });
    else {
      try { sessionStorage.setItem(CLAIM_STORAGE_KEY, message); } catch { /* ignore */ }
      router.push('/contact?open=form');
    }
  };

  const toHistory = () => router.push('/all_transactions');

  if (missing || !tx) {
    return (
      <BxScreen>
        <BxHeader title="Détail" onBack={toHistory} />
        {missing ? (
          <>
            <div className="bx-hero err"><div className="bx-halo"><IconBang /></div><div className="stat">Transaction introuvable</div></div>
            <div className="bx-btns"><Bt onClick={() => { setMissing(false); load(); }}>Réessayer</Bt><Bt tone="ret" onClick={toHistory}>Retour à l&apos;historique</Bt></div>
          </>
        ) : (
          <div className="space-y-4 px-4 pt-6"><div className="mx-auto h-14 w-14 rounded-full skeleton-shimmer" /><div className="mx-auto h-8 w-40 rounded-full skeleton-shimmer" /><div className="h-72 rounded-[18px] skeleton-shimmer" /></div>
        )}
      </BxScreen>
    );
  }

  // Écran de paiement (dépôt en attente) : bottom sheet au-dessus du détail, bouton « Fermer ».
  const paySheet = paying && isDeposit && state === 'pending' && (
    <div className="fixed inset-0 z-[55] flex flex-col justify-end bg-black/45 animate-in fade-in duration-200" onClick={() => setPaying(false)}>
      <div className="paysheet mx-auto flex max-h-[92dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl animate-in slide-in-from-bottom-10 duration-300" onClick={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 justify-center pb-1 pt-2.5"><div className="h-1.5 w-10 rounded-full bg-[#dfe5f0]" /></div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {full
            ? <PayScreen sheet tx={tx} left={left} busy={busy} error={error} onBack={() => setPaying(false)} onCancel={cancel} onPaid={() => setPaying(false)} />
            : <div className="px-4 py-6"><div className="h-80 rounded-[18px] skeleton-shimmer" /></div>}
        </div>
        <div className="shrink-0 border-t border-[#eef1f6] px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
          <Press className="block rounded-2xl border border-[#dfe5f0] bg-white py-3.5 text-center text-[15px] font-bold text-[#0f1b3d]" onClick={() => setPaying(false)}>Fermer</Press>
        </div>
      </div>
    </div>
  );

  const cls = state === 'ok' ? 'ok' : state === 'pending' ? 'att' : 'err';
  const Halo = state === 'ok' ? IconCheck : state === 'pending' ? IconClock : IconBang;
  const app = appLabel(tx.app) || tx.crypto?.name || '';
  const net = netLabel(tx.network);
  const phone = spacedPhone(tx.phone_number, tx.network?.indication);
  const cancelled = status === 'cancel' || status === 'canceled';

  const pick = choice && (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end bg-black/40 animate-in fade-in duration-200" onClick={() => setChoice(null)}>
      <div className="mx-auto w-full max-w-lg rounded-t-[28px] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-3 shadow-2xl animate-in slide-in-from-bottom-10 duration-300" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#dfe5f0]" />
        <p className="text-[18px] font-extrabold text-[#0f1b3d]">Envoyer une réclamation</p>
        <p className="mb-4 mt-1 text-[13.5px] text-[#5b6785]">Choisissez comment nous contacter. Les détails de la transaction sont déjà remplis.</p>
        {choice.ai && (
          <Press className="mb-3 flex items-center gap-3 rounded-2xl border-2 border-[#1f4fd8] bg-[#eaeffd] p-4" onClick={() => { setClaim(choice.message); setChoice(null); }}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1f4fd8] text-[22px]">🤖</span>
            <span className="flex-1">
              <span className="flex items-center gap-2 text-[15.5px] font-bold text-[#0f1b3d]">Assistance IA
                <span className="rounded-full bg-[#1f4fd8] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-white">Recommandé</span>
              </span>
              <span className="block text-[12.5px] text-[#5b6785]">Réponse immédiate, 24h/24</span>
            </span>
            <span className="text-[18px] text-[#1f4fd8]">›</span>
          </Press>
        )}
        {choice.wa && (
          <a href={choice.wa} target="_blank" rel="noopener noreferrer" onClick={() => setChoice(null)} className="mb-3 flex items-center gap-3 rounded-2xl border border-[#dfe5f0] bg-white p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e7f8ee]"><img src="/whatsapp.png" width={24} height={24} alt="" /></span>
            <span className="flex-1">
              <span className="block text-[15.5px] font-bold text-[#0f1b3d]">WhatsApp</span>
              <span className="block text-[12.5px] text-[#5b6785]">Écrire à un conseiller</span>
            </span>
            <span className="text-[18px] text-[#5b6785]">›</span>
          </a>
        )}
        <Press className="mt-1 block py-3 text-center text-[14.5px] font-semibold text-[#5b6785]" onClick={() => setChoice(null)}>Annuler</Press>
      </div>
    </div>
  );

  const chat = claim !== null && (
    <ChatSheet onClose={() => setClaim(null)} subtitle="Réclamation pour cette transaction" pageKey="transaction_detail" route="/transaction/detail" screenTitle="Réclamation transaction" initialMessage={claim} />
  );

  /* ------------------------------ Retrait ------------------------------ */
  if (isWithdrawal) {
    return (
      <><Mx n="16" fit cls={cls}>
        <MHd title={state === 'pending' ? 'Retrait' : 'Détail du retrait'} onBack={toHistory} />
        {state === 'pending' && isNew && <div className="ban">✓ Retrait initié avec succès !</div>}
        <div className="hero">
          <div className="halo" style={state === 'failed' ? { background: 'linear-gradient(145deg,#f3615c,#e0393e)', boxShadow: '0 0 0 9px #fdecec' } : undefined}><Halo /></div>
          <div className="pill" style={state === 'failed' ? { background: '#fdecec', color: '#e0393e' } : undefined}>{state === 'ok' ? 'Retrait payé' : state === 'pending' ? 'Paiement en cours' : cancelled ? 'Retrait annulé' : 'Retrait échoué'}</div>
          <div className="amt">{spaced(tx.amount)}<span className="c">XOF</span></div>
          <div className="way">
            {state === 'ok' ? <>Envoyé sur <b>{phone}</b><br />{`via ${net}`}</>
              : state === 'pending' ? <>Vous allez recevoir cette somme sur<br /><b>{phone}</b></>
                : <>Vers <b>{phone}</b><br />{`via ${net}`}</>}
          </div>
        </div>
        {state === 'ok' && <div className="note vert">Vérifiez que vous avez bien <b>reçu le montant</b> sur votre compte.</div>}
        {state === 'failed' && <div className="note" style={{ background: '#fdecec', border: '1.5px solid #f3c6c6', color: '#7e2220', textAlign: 'center' }}>{tx.error_message && tx.error_message.length < 140 ? tx.error_message : "Ce retrait n'a pas abouti."}</div>}
        <div className="card">
          {app && <WRow label="Plateforme" value={app} />}
          {net && <WRow label="Réseau" value={net} />}
          {phone && <WRow label="Numéro" value={phone} />}
          {tx.withdriwal_code && <WRow label="Code de retrait" value={tx.withdriwal_code} mono />}
          <WRow label="Date" value={receiptDate(tx.created_at)} />
          <WRow label="Référence" value={tx.reference} mono />
        </div>
        {state === 'pending' && <div className="note bleu">Le paiement part dès que votre code est vérifié. Vous verrez le <b>reçu</b> ici même une fois l&apos;argent envoyé.</div>}
        {state !== 'pending' && <div className="note bleu">{state === 'ok' ? "Vous n'avez rien reçu ? " : 'Un problème ? '}Envoyez-nous une <b>réclamation</b>, on vérifie tout de suite.</div>}
        <div className="btns">
          {state !== 'pending' && <Press className="bt rec" onClick={openClaim}>Envoyer une réclamation</Press>}
          <Press className="bt ret" onClick={toHistory}>Retour à l&apos;historique</Press>
        </div>
        <TelegramFollow className="mx-4 mt-3" />
      </Mx>{chat}{pick}{paySheet}</>
    );
  }

  /* ------------------------- Dépôt (et crypto) ------------------------- */
  const stat = state === 'ok' ? `${kind} réussi${type === 'sale' ? 'e' : ''}` : state === 'pending' ? `${kind} en attente` : `${kind} ${cancelled ? 'annulé' : 'échoué'}${type === 'sale' ? 'e' : ''}`;
  const wave = netKey(tx.network) === 'wave';
  const aTile = appTile(tx.app);
  const nTile = netTile(tx.network, null);
  const expired = timedOut || status === 'expired';
  const title = kind === 'Dépôt' ? 'Détail du dépôt' : kind === 'Achat' ? "Détail de l'achat" : 'Détail de la vente';
  return (
    <><Mx n="14" fit cls={cls}>
      <MHd title={title} onBack={toHistory} />
      <div className="hero">
        <div className="halo"><Halo /></div>
        <div className="stat">{stat}</div>
        <div className="amt">{spaced(tx.amount)}<span className="cur">XOF</span></div>
        <div className="way">{state === 'ok' && type === 'deposit' ? 'Rechargé sur ' : 'Vers '}<b>{app}</b> · via <b>{net}</b></div>
        {state === 'pending' && isDeposit && left !== null && <div className="note">⏳ Temps restant pour payer <b>{mmss(left)}</b></div>}
        {state === 'failed' && (expired || cancelled || tx.error_message) && (
          <div className="note">{expired ? 'Délai dépassé — veuillez créer une nouvelle demande.' : cancelled ? 'Demande annulée — créez-en une nouvelle pour déposer.' : (tx.error_message || '').length < 140 ? tx.error_message : "Ce dépôt n'a pas abouti."}</div>
        )}
      </div>
      <div className="card">
        {tx.crypto
          ? <Row icon={<Ic>₿</Ic>} label="Crypto" value={`${tx.crypto.name} (${tx.crypto.symbol})`} />
          : <Row icon={<div className="ic x" style={aTile.style}>{aTile.text}</div>} label="Application" value={app} />}
        <Row icon={wave && !tx.network?.image ? <div className="ic w">～</div> : <div className="ic" style={nTile.style}>{nTile.text}</div>} label="Réseau" value={net} />
        <Row icon={<Ic>☎</Ic>} label="Numéro" value={wave ? phone.replace(/^\+\d+ /, '') : phone} />
        {tx.crypto && <Row icon={<Ic>Σ</Ic>} label="Quantité" value={`${tx.total_crypto ?? ''} ${tx.crypto.symbol}`} />}
        {tx.wallet_link && <Row icon={<Ic>⚑</Ic>} label="Portefeuille" value={tx.wallet_link} mono copy={tx.wallet_link} />}
        {tx.hash && <Row icon={<Ic>#</Ic>} label="Hash" value={tx.hash} mono copy={tx.hash} />}
        {!tx.crypto && <Row icon={<Ic>⚑</Ic>} label={`ID ${app || 'joueur'}`} value={tx.user_app_id} />}
        <Row icon={<Ic>⏱</Ic>} label="Date" value={receiptDate(tx.created_at)} />
        <Row icon={<Ic>❏</Ic>} label="Référence" value={tx.reference} mono copy={tx.reference} />
      </div>
      {error && <div className="err0">{error}</div>}
      <div className="btns">
        {state === 'pending' && isDeposit
          ? <Press className="bt pay" onClick={() => setPaying(true)}>{`Continuer avec ${netStyle(tx.network).short} →`}</Press>
          : <Press className="bt rec" onClick={openClaim}>Envoyer une réclamation</Press>}
        <Press className="bt ret" onClick={toHistory}>Retour à l&apos;historique</Press>
      </div>
      <TelegramFollow className="mx-4 mt-3" />
    </Mx>{chat}{pick}{paySheet}</>
  );
}

export default function TransactionDetail() {
  return <Suspense fallback={<div className="bx" />}><Content /></Suspense>;
}
