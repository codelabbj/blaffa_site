'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStepHistory } from '@/components/blaffa/useStepHistory';
import api from '@/lib/axios';
import ConnectionError from '@/components/ConnectionError';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import { subscribeRealtimeEvents } from '@/lib/realtime-events';
import { filterDepositPlatforms, bootstrapTransactionEssentials } from '@/lib/transaction-data';
import {
  BxHeader, BxScreen, MHd, MPrg, Mx, PAY_WINDOW_SECONDS, Press, apiErrorText, appLabel, appTile, mmss,
  netKey, netLabel, netStyle, netTile, payDeadline, spaced, spacedPhone, txState, useCountdown,
} from '@/components/blaffa/ui';
import {
  AddPhoneStep, BetIdStep, FlowNetwork, NetworkStep, PhoneStep, PlatformStep, SavedId, SavedPhone,
  getLastNetwork, localPhone, setLastNetwork,
} from '@/components/blaffa/FlowSteps';

interface Platform {
  id: string; name: string; public_name?: string; image?: string; enable?: boolean; active_for_deposit?: boolean;
  minimun_deposit?: number | string | null; max_deposit?: number | string | null; deposit_bonus_percent?: number | string | null;
  deposit_message?: string | null;
}
interface DepositTx {
  id: string; amount: number; type_trans: string; status: string; reference: string; created_at: string;
  seconds_left?: number | null; phone_number?: string; user_app_id?: string; network?: FlowNetwork; app?: Platform;
  ussd_code?: string | null; transaction_link?: string | null; payment_phone?: string | null;
}
type Step = 'platform' | 'betId' | 'network' | 'phone' | 'addPhone' | 'amount' | 'confirm' | 'initiated';
const STEP_ORDER: readonly Step[] = ['platform', 'betId', 'network', 'phone', 'addPhone', 'amount', 'confirm', 'initiated'];

const CHIPS = [500, 1000, 2000, 5000, 10000];
const DEFAULT_MIN = 300;
const MAX_DIGITS = 8;
/* « Payer avec … » : couleur Wave dans la maquette ; les autres reprennent leur bouton des écrans 11 à 13. */
const BLUE_PAY = { background: 'linear-gradient(135deg,#1f4fd8,#24407e)', boxShadow: '0 8px 18px rgba(31,79,216,.27)' };
const PAY_BG: Record<string, React.CSSProperties | undefined> = {
  orange: { background: 'linear-gradient(135deg,#ff9a3d,#ef6f00)', boxShadow: '0 8px 18px rgba(239,111,0,.3)' },
  moov: { background: 'linear-gradient(135deg,#ff9152,#e25c13)', boxShadow: '0 8px 18px rgba(226,92,19,.32)' },
};

export default function Deposits() {
  const router = useRouter();
  const { step, go: goStep, setStep } = useStepHistory<Step>('platform', STEP_ORDER);
  const [platforms, setPlatforms] = useState<Platform[]>(() => filterDepositPlatforms(getCache<Platform[]>(CACHE_KEYS.DEPOSIT_PLATFORMS) || []));
  const [networks, setNetworks] = useState<FlowNetwork[]>(() => getCache<FlowNetwork[]>(CACHE_KEYS.DEPOSIT_NETWORKS) || []);
  const [savedIds, setSavedIds] = useState<SavedId[]>(() => getCache<SavedId[]>(CACHE_KEYS.SAVED_IDS) || []);
  const [phones, setPhones] = useState<SavedPhone[]>(() => getCache<SavedPhone[]>(CACHE_KEYS.USER_PHONES) || []);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [platform, setPlatform] = useState<Platform | null>(null);
  const [betId, setBetId] = useState('');
  const [network, setNetwork] = useState<FlowNetwork | null>(null);
  const [phone, setPhone] = useState<SavedPhone | null>(null);
  const [editing, setEditing] = useState<SavedPhone | null>(null);
  const [amount, setAmount] = useState('');

  const [tx, setTx] = useState<DepositTx | null>(null);
  const [justCreated, setJustCreated] = useState(false);
  const [deadline, setDeadline] = useState<number | null>(null);
  const left = useCountdown(deadline);

  const loadFromCache = useCallback(() => {
    const p = getCache<Platform[]>(CACHE_KEYS.DEPOSIT_PLATFORMS);
    const n = getCache<FlowNetwork[]>(CACHE_KEYS.DEPOSIT_NETWORKS);
    const i = getCache<SavedId[]>(CACHE_KEYS.SAVED_IDS);
    const u = getCache<SavedPhone[]>(CACHE_KEYS.USER_PHONES);
    if (p) setPlatforms(filterDepositPlatforms(p));
    if (n) setNetworks(n);
    if (i) setSavedIds(i);
    if (u) setPhones(u);
    return !!p && !!n;
  }, []);

  const init = useCallback(async () => {
    setOffline(false);
    setError('');
    const token = localStorage.getItem('accessToken');
    if (!loadFromCache() && token) {
      await bootstrapTransactionEssentials();
      loadFromCache();
    }
    try {
      const { data } = await api.get('/blaffa/v2/setting/');
      const settings = Array.isArray(data) ? data[0] : data;
      if (settings) {
        setCache(CACHE_KEYS.SETTINGS, settings);
        if (settings.deposit_enable === false) return router.replace('/dashboard');
      }
    } catch (e) {
      if (!(e as { response?: unknown }).response && !getCache(CACHE_KEYS.DEPOSIT_NETWORKS)) setOffline(true);
    }
    // Une demande encore valable : on la reprend (une demande expirée est ignorée).
    try {
      if (token) {
        const { data } = await api.get<DepositTx>('/blaffa/last-transaction');
        const end = payDeadline(data);
        if (data?.type_trans === 'deposit' && end && end > Date.now() && data.id) {
          // Demande encore valable : directement sur l'écran de paiement (plus de page intermédiaire).
          router.replace(`/transaction/detail?id=${data.id}&pay=1`);
          return;
        }
      }
    } catch { /* aucune transaction */ }
    setLoading(false);
  }, [loadFromCache, router]);

  useEffect(() => { init(); }, [init]);

  // Suivi automatique de la demande en cours : payée → reçu
  const txId = step === 'initiated' ? tx?.id : undefined;
  useEffect(() => {
    if (!txId) return;
    let stop = false;
    const onFresh = (fresh: DepositTx) => {
      if (stop || String(fresh?.id) !== String(txId)) return;
      const state = txState(fresh.status);
      if (state === 'ok') router.replace(`/transaction/detail?id=${txId}`);
      else {
        setTx((prev) => ({ ...(prev as DepositTx), ...fresh, network: fresh.network || prev?.network, app: fresh.app || prev?.app }));
        if (state === 'failed') setDeadline(Date.now());
      }
    };
    const id = setInterval(async () => {
      try { onFresh((await api.get(`/blaffa/transaction/${txId}`)).data); } catch { /* prochain essai */ }
    }, 5000);
    const unsub = subscribeRealtimeEvents((e) => { if (e.kind === 'transaction') onFresh(e.transaction as unknown as DepositTx); });
    return () => { stop = true; clearInterval(id); unsub(); };
  }, [txId, router]);

  const value = Number(amount || 0);
  // Solde de notre caisse sur la plateforme de pari (dépôt maximum possible maintenant, bonus déduit).
  const [balanceMax, setBalanceMax] = useState<number | null>(null);
  const platformId = platform?.id;
  useEffect(() => {
    setBalanceMax(null);
    if (!platformId) return;
    let live = true;
    api.get(`/blaffa/app-balance/${encodeURIComponent(String(platformId))}/`)
      .then(({ data }) => { if (live && typeof data?.max_deposit === 'number') setBalanceMax(data.max_deposit); })
      .catch(() => { /* solde inconnu : on ne bloque pas */ });
    return () => { live = false; };
  }, [platformId]);
  const limits = useMemo(() => {
    const appMin = Number(platform?.minimun_deposit) || DEFAULT_MIN;
    const appMax = Number(platform?.max_deposit) || 1000000;
    const netMin = Number(network?.minimum_deposit) || (netKey(network) === 'moov' ? 505 : 0);
    const netMax = Number(network?.maximum_deposit) || Infinity;
    const base = Math.min(appMax, netMax);
    const byBalance = balanceMax !== null && balanceMax < base;
    return { min: Math.max(appMin, netMin), max: byBalance ? (balanceMax as number) : base, byNetwork: netMin > appMin || netMax < appMax, byBalance };
  }, [platform, network, balanceMax]);
  const amountOk = value >= limits.min && value <= limits.max;

  // Saisie au clavier numérique du téléphone (plus de pavé à l'écran).
  const onAmount = (raw: string) => setAmount(raw.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS));
  const amountInput = (cls: string, color?: string) => (
    <input className={`n amtin ${cls}`} inputMode="numeric" pattern="[0-9]*" placeholder="0" aria-label="Montant à déposer"
      autoComplete="off" value={amount ? spaced(value) : ''} onChange={(e) => onAmount(e.target.value)}
      style={{ width: `${Math.max(1, (amount ? spaced(value) : '0').length * 0.62 + 0.15)}em`, color }} />
  );

  const submit = async () => {
    if (!platform || !network || !phone || !amountOk || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<DepositTx>(`/blaffa/transaction/v2?country_code=${network.country_code?.toLowerCase() || 'ci'}`, {
        type_trans: 'deposit',
        amount: value,
        app_id: platform.id,
        network_id: network.id,
        phone_number: localPhone(phone.phone, network.indication),
        user_app_id: betId,
        source: 'web',
      });
      setLastNetwork('deposit', network.id);
      // Comme l'ancien code : on lance le paiement tout de suite puis on ouvre l'écran de paiement.
      const { data: fin } = await api.post<DepositTx>('/blaffa/finalize-transaction-user', { reference: data.reference });
      const ready = { ...data, ...(fin || {}) };
      const wave = netKey(ready.network || network) === 'wave' && !!ready.payment_phone;
      if (ready.ussd_code && !ready.transaction_link && !wave) {
        // Écran de paiement (code USSD visible) d'abord, puis ouverture du composeur une fois la page affichée.
        const code = ready.ussd_code;
        router.replace(`/transaction/detail?id=${ready.id || data.id}&pay=1`);
        setTimeout(() => dialUssd(code), 700);
        return;
      }
      router.push(`/transaction/detail?id=${ready.id || data.id}&pay=1`);
    } catch (e) {
      setError(apiErrorText(e));
      setBusy(false);
    }
  };

  /** Ouvre le composeur avec le code USSD (comme l'ancien attemptDialerRedirect). */
  const dialUssd = (code: string) => {
    try {
      const a = document.createElement('a');
      a.href = `tel:${code.replace(/#/g, '%23')}`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 100);
    } catch { /* composeur indisponible : le code reste affiché à l'écran */ }
  };

  const pay = async () => {
    if (!tx || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/blaffa/finalize-transaction-user', { reference: tx.reference });
      router.push(`/transaction/detail?id=${tx.id}&pay=1`);
    } catch (e) {
      const res = (e as { response?: { data?: { code?: string } } }).response;
      if (res?.data?.code === 'expired') setDeadline(Date.now());
      else setError(apiErrorText(e));
      setBusy(false);
    }
  };

  const restart = () => {
    setTx(null); setDeadline(null); setJustCreated(false); setAmount(''); setPlatform(null); setBetId('');
    setNetwork(null); setPhone(null); setError(''); setStep('platform');
  };

  const cancel = async () => {
    if (!tx || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/blaffa/cancel-transaction', { reference: tx.reference });
      restart();
    } catch (e) {
      if ((e as { response?: { status?: number } }).response?.status === 404) restart();
      else setError(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const go = (s: Step) => { setError(''); goStep(s); };

  if (offline) return <BxScreen><BxHeader title="Dépôt" onBack={() => router.push('/dashboard')} /><ConnectionError onRetry={init} /></BxScreen>;

  if (step === 'betId' && platform) {
    return <BetIdStep flow="Dépôt" platform={platform} savedIds={savedIds} onSavedIds={setSavedIds} onBack={() => go('platform')} onSelect={(id) => { setBetId(id); go('network'); }} />;
  }
  if (step === 'network') {
    return <NetworkStep flow="Dépôt" networks={networks} lastUsedId={getLastNetwork('deposit')} onBack={() => go('betId')} onSelect={(n) => { setNetwork(n); go('phone'); }} />;
  }
  if (step === 'phone' && network) {
    return <PhoneStep flow="Dépôt" network={network} phones={phones} onPhones={setPhones} onBack={() => go('network')} onAdd={() => { setEditing(null); go('addPhone'); }} onEdit={(p) => { setEditing(p); go('addPhone'); }} onSelect={(p) => { setPhone(p); go('amount'); }} />;
  }
  if (step === 'addPhone' && network) {
    return <AddPhoneStep key={editing?.id || 'new'} edit={editing} flow="Dépôt" network={network} onPhones={setPhones} onBack={() => go('phone')} onAdded={() => go('phone')} />;
  }

  if (step === 'amount' && platform && network && phone) {
    const netName = netStyle(network).short;
    const tooLow = value > 0 && value < limits.min;
    const tooHigh = value > limits.max;
    const bonus = Number(platform.deposit_bonus_percent) || 0;
    const received = Math.floor(value * (1 + bonus / 100));
    const balanceText = (max: number) => !limits.byBalance
      ? `⚠ C'est trop — déposez au plus ${spaced(max)} FCFA`
      : max < limits.min
        ? `⚠ Les dépôts sur ${appLabel(platform)} sont momentanément indisponibles. Réessayez plus tard.`
        : `⚠ Solde ${appLabel(platform)} insuffisant pour ce montant — déposez au plus ${spaced(max)} FCFA pour le moment.`;
    // Messages du backend, comme l'ancien écran : réseau, consigne (tape_code), plateforme.
    const notices = [
      { text: network.deposit_message, bg: '#eff4fe', fg: '#24407e' },
      { text: network.tape_code, bg: '#e9f8ef', fg: '#17663a' },
      { text: platform.deposit_message, bg: '#fff6e5', fg: '#8a5a00' },
    ].filter((n) => (n.text || '').trim());
    const aTile = appTile(platform);
    const wave = netKey(network) === 'wave';
    const nTile = netTile(network, wave ? 'w' : null);
    // Moov : écran dédié (maquette 13)
    if (netKey(network) === 'moov') {
      return (
        <Mx n="13" fit>
          <div className="vwrap">
            <MHd title={`Dépôt ${netName}`} onBack={() => go('phone')} />
            <MPrg label="Montant" step={5} bar="pbar" />
            <div className="mz">
              <div className="q">{`Combien voulez-vous déposer sur ${appLabel(platform)} ?`}</div>
              <div className="flab">MONTANT À DÉPOSER</div>
              <label className={`field ${tooLow || tooHigh ? 'ko' : ''}`} aria-live="polite">
                {amountInput('', tooLow || tooHigh ? '#9c1f1e' : undefined)}<span className="c2">FCFA</span>
              </label>
              <div className="lim">{`${netName} : de `}<b>{spaced(limits.min)}</b> à <b>{`${spaced(limits.max)} FCFA`}</b></div>
              {tooLow && <div className="fb ko">{`⚠ Trop peu — un paiement ${netName} commence à ${spaced(limits.min)} FCFA`}</div>}
              {tooHigh && <div className="fb ko">{balanceText(limits.max)}</div>}
              {amountOk && <div className="fb ok">✓ Vous pouvez continuer</div>}
            </div>
            <div className="vsteps" style={{ marginTop: 12 }}>
              <div className="vsr"><span className="n">i</span><span className="x">Sur <b>{netName}</b>, aucun paiement n&apos;est possible <b>{`en dessous de ${spaced(limits.min)} FCFA`}</b>. Augmentez le montant pour continuer.</span></div>
            </div>
            {notices.map((n, i) => <div key={i} className="fb" style={{ margin: '9px 16px 0', background: n.bg, color: n.fg }}>{n.text}</div>)}
            <div style={{ padding: '11px 16px 15px' }}><Press className={`wbt ${amountOk ? '' : 'off'}`} off={!amountOk} onClick={() => go('confirm')}>Continuer</Press></div>
          </div>
        </Mx>
      );
    }
    return (
      <Mx n="07" fit>
        <MHd title="Dépôt" onBack={() => go('phone')} />
        <MPrg label="Montant" step={5} />
        <div className="ask">
          <h2>Quel montant voulez-vous<br />{`déposer sur ${appLabel(platform)} ?`}</h2>
          <div className="sub">👇 Touchez le champ pour saisir le montant</div>
        </div>
        <div className="fwrap">
          <div className="flab">MONTANT À DÉPOSER</div>
          <label className="field" style={tooLow || tooHigh ? { borderColor: '#e0393e', boxShadow: '0 0 0 4px rgba(224,57,62,.1)' } : undefined} aria-live="polite">
            {amountInput('')}<span className="c">FCFA</span>
          </label>
          {!value && (
            <div className="limits"><span>Minimum <b>{`${spaced(limits.min)} FCFA`}</b></span><span>Maximum <b>{`${spaced(limits.max)} FCFA`}</b></span></div>
          )}
          {tooLow && <div className="fb ko">{`⚠ C'est trop peu — déposez au moins ${spaced(limits.min)} FCFA`}</div>}
          {tooHigh && <div className="fb ko">{balanceText(limits.max)}</div>}
          {amountOk && <div className="fb ok">✓ Vous pouvez continuer</div>}
        </div>
        <div className="cl">OU CHOISISSEZ UN MONTANT</div>
        <div className="chips">
          {CHIPS.map((c) => <Press key={c} className={`chip ${c === value ? 'sel' : ''}`} onClick={() => setAmount(String(c))}>{spaced(c)}</Press>)}
        </div>
        <div className="path">
          <div className="pr"><div className={`lg ${wave ? 'w' : ''}`} style={nTile.style}>{nTile.text}</div><div className="m"><div className="t">{`VOUS PAYEZ AVEC ${netName.toUpperCase()}`}</div><div className="d">{spacedPhone(phone.phone, network.indication)}</div></div><div className="am">{amountOk ? `−${spaced(value)}` : '—'}</div></div>
          <div className="sepa"><span className="ar">↓</span><span className="ln" /><span className="tg">{bonus > 0 ? `Crédit automatique +${bonus}%` : 'Crédit automatique'}</span><span className="ln" /></div>
          <div className="pr"><div className="lg x" style={aTile.style}>{aTile.text}</div><div className="m"><div className="t">{`VOUS RECEVEZ SUR ${appLabel(platform)}`}</div><div className="d">{betId}</div></div><div className={`am ${amountOk ? 'in' : ''}`}>{amountOk ? `+${spaced(received)}` : '—'}</div></div>
        </div>
        {notices.map((n, i) => <div key={i} className="fb" style={{ margin: '9px 16px 0', background: n.bg, color: n.fg }}>{n.text}</div>)}
        <div className="btns"><Press className={`bt ${amountOk ? '' : 'off'}`} off={!amountOk} onClick={() => go('confirm')}>Continuer</Press></div>
      </Mx>
    );
  }

  const recapLines = (app: Platform | null | undefined, net: FlowNetwork | null | undefined, id: string, tel: string) => {
    const a = appTile(app);
    const wave = netKey(net) === 'wave';
    const n = netTile(net, wave ? 'w' : null, 8);
    return (
      <div className="lines">
        <div className="ln"><span className="l">Plateforme</span><span className="v"><span className="lg x" style={a.style}>{a.text}</span>{appLabel(app)}</span></div>
        <div className="ln"><span className="l">ID joueur</span><span className="v">{id}</span></div>
        <div className="ln"><span className="l">Paiement</span><span className="v"><span className={`lg ${wave ? 'w' : ''}`} style={n.style}>{n.text}</span>{netLabel(net)}</span></div>
        <div className="ln"><span className="l">Téléphone</span><span className="v">{spacedPhone(tel, net?.indication)}</span></div>
      </div>
    );
  };

  if (step === 'confirm' && platform && network && phone) {
    return (
      <Mx n="08" fit>
        <MHd title="Dépôt" onBack={() => go('amount')} />
        <MPrg label="Confirmation" step={6} />
        <div className="recap">
          <div className="top"><div className="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"><line x1="17" y1="7" x2="7" y2="17" /><polyline points="17 17 7 17 7 7" /></svg></div><div className="lb">Vous déposez</div><div className="am">{spaced(value)}<small>FCFA</small></div></div>
          {recapLines(platform, network, betId, phone.phone)}
        </div>
        <div className="cond">
          <div className="ct"><span className="sh">🛡</span>En confirmant, vous déclarez</div>
          <p>Payer avec <b>vos propres fonds</b> et avoir <b>au moins 18 ans</b>.</p>
          <p>Agir de votre plein gré.</p>
          <p>BLAFFA est un <b>intermédiaire technique</b> : aucune influence sur vos paris, gains ou pertes.</p>
        </div>
        <div className="alert">
          <div className="bang">!</div>
          <div>
            <div className="at">Aucun retour en arrière</div>
            <div className="ax">Une fois le dépôt validé, <b>aucun remboursement ni annulation</b> n&apos;est possible.</div>
            <div className="aw">En cas de non-réception, contactez le support WhatsApp officiel de BLAFFA.</div>
          </div>
        </div>
        {error && <div className="err0">{error}</div>}
        <div className="btns">
          <Press className="bt conf" loading={busy} onClick={submit}>Confirmer le dépôt</Press>
          <Press className="bt mod" off={busy} onClick={() => go('amount')}>Modifier</Press>
        </div>
      </Mx>
    );
  }

  if (step === 'initiated' && tx) {
    const expired = left === 0 || txState(tx.status) === 'failed';
    const key = netKey(tx.network);
    return (
      <Mx n="09" fit>
        <MHd title="Dépôt" onBack={() => router.push('/dashboard')} />
        <MPrg label="Confirmation" step={6} />
        {!expired && <div className="ok-ban">{justCreated ? '✓ Transaction initiée avec succès !' : '✓ Votre demande est toujours en cours'}</div>}
        <div className="recap" style={expired ? { marginTop: 14 } : undefined}>
          <div className="top"><div className="lb">{expired ? 'Demande de dépôt' : 'Vous déposez'}</div><div className="am" style={expired ? { color: '#9aa5ba' } : undefined}>{spaced(tx.amount)}<small>FCFA</small></div></div>
          {recapLines(tx.app, tx.network, tx.user_app_id || betId, tx.phone_number || phone?.phone || '')}
        </div>
        {expired ? (
          <div className="cd exp">
            <div className="t">⌛ Délai dépassé</div>
            <div className="n">Demande expirée</div>
            <div className="s">Les 5 minutes sont écoulées. Cette demande n&apos;est plus valable — créez-en une nouvelle pour déposer.</div>
          </div>
        ) : (
          <div className="cd">
            <div className="t">⏳ Temps restant pour payer</div>
            <div className="n">{mmss(left)}</div>
            <div className="cdbar"><i style={{ width: `${Math.min(100, ((left || 0) / PAY_WINDOW_SECONDS) * 100)}%` }} /></div>
            <div className="s">Passé ce délai, la demande est annulée et vous devrez en créer une nouvelle.</div>
          </div>
        )}
        {error && <div className="err0">{error}</div>}
        <div className="btns">
          {expired ? (
            <>
              <Press className="bt nouv" onClick={restart}>Créer une nouvelle demande</Press>
              <Press className="bt annul" onClick={() => router.push('/dashboard')}>Retour à l&apos;accueil</Press>
            </>
          ) : (
            <>
              <Press className="bt pay" style={key === 'wave' ? undefined : PAY_BG[key] || BLUE_PAY} loading={busy} onClick={pay}>{`Payer avec ${netStyle(tx.network).short} →`}</Press>
              <Press className="bt annul" off={busy} onClick={cancel}>Annuler la demande</Press>
            </>
          )}
        </div>
      </Mx>
    );
  }

  return (
    <PlatformStep title="Dépôt" hint="Le compte de pari à recharger." platforms={platforms} loading={loading}
      onBack={() => router.push('/dashboard')}
      onSelect={(p) => {
        if (!localStorage.getItem('accessToken')) { window.location.href = '/login'; return; }
        setPlatform(p);
        go('betId');
      }} />
  );
}
