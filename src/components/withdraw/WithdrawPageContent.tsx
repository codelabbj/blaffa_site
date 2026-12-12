'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStepHistory } from '@/components/blaffa/useStepHistory';
import api from '@/lib/axios';
import ConnectionError from '@/components/ConnectionError';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import { filterWithdrawPlatforms, bootstrapTransactionEssentials } from '@/lib/transaction-data';
import {
  BxHeader, BxScreen, HelpMedia, MHd, MPrg, Mx, Press, apiErrorText, appLabel, appTile, netLabel, spaced, spacedPhone,
} from '@/components/blaffa/ui';
import {
  AddPhoneStep, BetIdStep, FlowNetwork, NetworkStep, PhoneStep, PlatformStep, SavedId, SavedPhone,
  getLastNetwork, localPhone, setLastNetwork,
} from '@/components/blaffa/FlowSteps';

interface Platform {
  id: string; name: string; public_name?: string; image?: string; enable?: boolean; active_for_with?: boolean;
  city?: string | null; street?: string | null; minimun_with?: number | string | null; max_win?: number | string | null;
  withdrawal_link?: string | null;
  profile_help_media?: string | null; profile_help_content?: string | null;
  bonus_help_media?: string | null; bonus_help_content?: string | null;
}
type Step = 'platform' | 'betId' | 'network' | 'phone' | 'addPhone' | 'help' | 'details';
const STEP_ORDER: readonly Step[] = ['platform', 'betId', 'network', 'phone', 'addPhone', 'help', 'details'];
type Help = 'profile' | 'bonus';

const DEFAULT_HELP: Record<Help, React.ReactNode[]> = {
  profile: [
    <>Ouvrez <b>Mon compte</b> puis <b>Profil personnel</b>.</>,
    <>Renseignez <b>nom, prénom, date de naissance</b> et l&apos;adresse.</>,
    <>Enregistrez. Sans ces informations, <b>le retrait est refusé</b>.</>,
  ],
  bonus: [
    <>Ouvrez <b>Mon compte</b> puis <b>Bonus</b>.</>,
    <>Choisissez le bonus en attente et appuyez sur <b>Rejeter</b>.</>,
    <>Confirmez. Tant qu&apos;un bonus est actif, <b>le retrait reste bloqué</b>.</>,
  ],
};
const HELP_TITLE: Record<Help, { icon: string; row: string; sub: string; title: string }> = {
  profile: { icon: '👤', row: 'Comment remplir le profil personnel', sub: 'Obligatoire pour retirer', title: 'Remplir le profil personnel' },
  bonus: { icon: '🎁', row: 'Comment rejeter un bonus', sub: 'Un bonus en attente bloque le retrait', title: 'Rejeter un bonus' },
};

export default function Withdraw() {
  const router = useRouter();
  const { step, go: goStep } = useStepHistory<Step>('platform', STEP_ORDER);
  const [platforms, setPlatforms] = useState<Platform[]>(() => filterWithdrawPlatforms(getCache<Platform[]>(CACHE_KEYS.WITHDRAW_PLATFORMS) || []));
  const [networks, setNetworks] = useState<FlowNetwork[]>(() => getCache<FlowNetwork[]>(CACHE_KEYS.WITHDRAW_NETWORKS) || []);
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
  const [networkMax, setNetworkMax] = useState<number | null>(null);
  // Soldes des autres réseaux (SUPER PRO) et réseaux proposés par le serveur quand le solde manque.
  const [others, setOthers] = useState<Record<string, number>>({});
  const [serverAlts, setServerAlts] = useState<string[]>([]);
  const [help, setHelp] = useState<Help | null>(null);
  const [amount, setAmount] = useState('');
  const [code, setCode] = useState('');
  const [pendingTx, setPendingTx] = useState<{ id: string } | null>(null);

  const loadFromCache = useCallback(() => {
    const p = getCache<Platform[]>(CACHE_KEYS.WITHDRAW_PLATFORMS);
    const n = getCache<FlowNetwork[]>(CACHE_KEYS.WITHDRAW_NETWORKS);
    const i = getCache<SavedId[]>(CACHE_KEYS.SAVED_IDS);
    const u = getCache<SavedPhone[]>(CACHE_KEYS.USER_PHONES);
    if (p) setPlatforms(filterWithdrawPlatforms(p));
    if (n) setNetworks(n);
    if (i) setSavedIds(i);
    if (u) setPhones(u);
    return !!p && !!n;
  }, []);

  const init = useCallback(async () => {
    setOffline(false);
    setError('');
    if (!loadFromCache() && localStorage.getItem('accessToken')) {
      await bootstrapTransactionEssentials();
      loadFromCache();
    }
    try {
      const { data } = await api.get('/blaffa/v2/setting/');
      const settings = Array.isArray(data) ? data[0] : data;
      if (settings) {
        setCache(CACHE_KEYS.SETTINGS, settings);
        if (settings.withdraw_enable === false) return router.replace('/dashboard');
      }
    } catch (e) {
      if (!(e as { response?: unknown }).response && !getCache(CACHE_KEYS.WITHDRAW_NETWORKS)) setOffline(true);
    }
    // Une transaction encore en attente : on prévient, comme avant.
    try {
      if (localStorage.getItem('accessToken')) {
        const { data } = await api.get('/blaffa/last-transaction');
        setPendingTx(data?.id && String(data.status).toLowerCase() === 'pending' ? data : null);
      }
    } catch { /* aucune transaction */ }
    setLoading(false);
  }, [loadFromCache, router]);
  useEffect(() => { init(); }, [init]);

  const platformMin = Number(platform?.minimun_with) || 100;
  const platformMax = Number(platform?.max_win) || 1000000;
  const max = networkMax !== null ? Math.min(platformMax, networkMax) : platformMax;
  const min = platformMin;
  const networkEmpty = networkMax !== null && networkMax < min;
  const value = Number(amount || 0);
  const tooLow = value > 0 && value < min;
  const tooHigh = value > max;
  const amountOk = value > 0 && !tooLow && !tooHigh;
  // Montant au-dessus du solde du réseau (et non de la limite de la plateforme) : « solde insuffisant ».
  const balanceShort = networkMax !== null && networkMax < platformMax && value > networkMax;
  const altNets = network ? networks.filter((n) => String(n.id) !== String(network.id)
    && ((others[String(n.id)] ?? -1) >= Math.max(value, min) || serverAlts.includes(String(n.id)))) : [];
  const codeOk = code.trim().length >= 3;

  const go = (s: Step) => { setError(''); goStep(s); };

  const selectNetwork = (n: FlowNetwork) => {
    setNetwork(n);
    setNetworkMax(null);
    setOthers({});
    setServerAlts([]);
    go('phone');
    api.get(`/blaffa/flashpay/devices/${encodeURIComponent(String(n.id))}/balance/`, { params: { network_id: n.id, default_amount: platformMax } })
      .then(({ data }) => {
        const balance = Number(data?.amount ?? platformMax);
        if (Number.isFinite(balance)) setNetworkMax(balance);
        const o: Record<string, number> = {};
        for (const x of (data?.others || []) as { network_id: string; amount: number }[]) o[String(x.network_id)] = Number(x.amount) || 0;
        setOthers(o);
      })
      .catch(() => setNetworkMax(null));
  };

  const submit = async (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    if (!platform || !network || !phone || !amountOk || !codeOk || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post(`/blaffa/transaction/v3?country_code=${network.country_code?.toLowerCase() || 'ci'}`, {
        type_trans: 'withdrawal',
        withdriwal_code: code.trim(),
        phone_number: localPhone(phone.phone, network.indication),
        network_id: network.id,
        app_id: platform.id,
        user_app_id: betId,
        source: 'web',
        amount: value,
      });
      setLastNetwork('withdrawal', network.id);
      router.replace(`/transaction/detail?id=${data.id}&new=1`);
    } catch (err) {
      const alts = (err as { response?: { data?: { alternatives?: { id: string | number }[] } } })?.response?.data?.alternatives;
      setServerAlts(Array.isArray(alts) ? alts.map((a) => String(a.id)) : []);
      setError(apiErrorText(err));
      setBusy(false);
    }
  };

  if (offline) return <BxScreen><BxHeader title="Retrait" onBack={() => router.push('/dashboard')} /><ConnectionError onRetry={init} /></BxScreen>;

  if (step === 'betId' && platform) {
    return <BetIdStep flow="Retrait" platform={platform} savedIds={savedIds} onSavedIds={setSavedIds} onBack={() => go('platform')} onSelect={(id) => { setBetId(id); go('network'); }} />;
  }
  if (step === 'network') {
    return <NetworkStep flow="Retrait" networks={networks} lastUsedId={getLastNetwork('withdrawal')} onBack={() => go('betId')} onSelect={selectNetwork} />;
  }
  if (step === 'phone' && network) {
    return <PhoneStep flow="Retrait" network={network} phones={phones} onPhones={setPhones} onBack={() => go('network')} onAdd={() => { setEditing(null); go('addPhone'); }} onEdit={(p) => { setEditing(p); go('addPhone'); }} onSelect={(p) => { setPhone(p); go('help'); }} />;
  }
  if (step === 'addPhone' && network) {
    return <AddPhoneStep key={editing?.id || 'new'} edit={editing} flow="Retrait" network={network} onPhones={setPhones} onBack={() => go('phone')} onAdded={() => go('phone')} />;
  }

  if (step === 'help' && platform) {
    const media = help === 'profile' ? platform.profile_help_media : platform.bonus_help_media;
    const content = help === 'profile' ? platform.profile_help_content : platform.bonus_help_content;
    const custom = (content || '').split('\n').map((l) => l.trim()).filter(Boolean);
    return (
      <Mx n="15" fit>
        <MHd title="Retrait" onBack={() => go('phone')} />
        <MPrg label="Coordonnées" step={5} />
        <div className="ttl">
          <h2>Coordonnées de retrait</h2>
          <p>Sur <b>{appLabel(platform)}</b>, choisissez exactement ces informations pour que votre retrait nous parvienne.</p>
        </div>
        <div className="aides">
          {(['profile', 'bonus'] as Help[]).map((h) => (
            <Press key={h} className="aide" onClick={() => setHelp(h)}>
              <div className="ic">{HELP_TITLE[h].icon}</div>
              <div className="tx"><div className="t">{HELP_TITLE[h].row}</div><div className="s">{HELP_TITLE[h].sub}</div></div><span className="cv">›</span>
            </Press>
          ))}
        </div>
        <div className="repro">
          <div className="rh"><span className="lg" style={appTile(platform).style}>{appTile(platform).text}</span><span className="t">{`${appLabel(platform)} Espèces`}</span></div>
          <div className="form">
            <div className="fr"><div className="l">Montant<br /><span style={{ fontWeight: 600, fontSize: 10, color: '#5d6b7a' }}>{`(Min. ${min.toFixed(2)} XOF)`}</span></div><div className="v">{min.toFixed(2)}</div></div>
            <div className="fr"><div className="l">Ville :</div><div className="v sel"><em>{platform.city || '—'}</em></div></div>
            <div className="fr"><div className="l">Rue :</div><div className="v sel"><em>{platform.street || '—'}</em></div></div>
            <div className="conf">CONFIRMER</div>
          </div>
        </div>
        <Press className="suite" onClick={() => go('details')}>J&apos;ai déjà le code de retrait →</Press>
        <div className="note">Les champs <b>Ville</b> et <b>Rue</b> surlignés changent selon la plateforme.</div>
        {help && (
          <div className="dim" role="dialog" aria-modal="true" onClick={() => setHelp(null)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()}>
              <div className="grab" />
              <h3><span className="ic">{HELP_TITLE[help].icon}</span>{HELP_TITLE[help].title}</h3>
              {media && <HelpMedia src={media} />}
              <div style={{ marginTop: 10 }}>
                {(custom.length ? custom : DEFAULT_HELP[help]).map((line, i) => (
                  <div className="sr" key={i}><span className="n">{i + 1}</span><span className="x">{line}</span></div>
                ))}
              </div>
              <Press className="close" onClick={() => setHelp(null)}>J&apos;ai compris</Press>
            </div>
          </div>
        )}
      </Mx>
    );
  }

  if (step === 'details' && platform && network && phone) {
    const app = appLabel(platform);
    const bad = tooLow || tooHigh;
    const fee = network.with_fee ? Number(network.fee_percent) || 0 : 0;
    return (
      <Mx n="15" fit>
        <form onSubmit={submit} style={{ display: 'contents' }}>
          <MHd title="Retrait" onBack={() => go('help')} />
          <div className="prg"><div className="lr"><span className="l">Montant &amp; code</span><span className="r">Étape 6/6</span></div><div className="bar"><i style={{ width: '100%' }} /></div></div>
          <div className="ttl"><h2>Finaliser votre retrait</h2><p>Indiquez le montant, puis le code donné par <b>{app}</b>.</p></div>
          <div style={{ padding: '0 15px' }}>
            <div className={`wlab ${bad ? 'ko' : ''}`}><i>1</i><span>MONTANT DU RETRAIT</span></div>
            <label className={`wfield ${bad ? 'ko' : ''}`}>
              <input inputMode="numeric" autoFocus placeholder="0" aria-label="Montant du retrait" value={amount ? spaced(amount) : ''}
                style={{ width: `${Math.max(1, (amount ? spaced(amount) : '0').length * 0.56 + 0.1)}em` }}
                onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9))} />
              <span className="u">XOF</span>
            </label>
            {!networkEmpty && <div className="wlim">Retraits acceptés : de <b>{spaced(min)}</b> à <b>{`${spaced(max)} XOF`}</b></div>}
            {networkEmpty ? (
              <div className="wko">⚠ Le solde disponible sur <b>{netLabel(network)}</b> est insuffisant pour le moment.<br />Patientez ou choisissez un autre réseau.</div>
            ) : amountOk ? <div className="wok">✓ Montant accepté</div>
              : balanceShort ? <div className="wko">⚠ <b>{`Solde insuffisant sur ${netLabel(network)}.`}</b> Le maximum possible maintenant est de <b>{`${spaced(max)} XOF`}</b>.{altNets.length > 0 ? <><br />Choisissez un autre réseau ci-dessous.</> : <><br />Réessayez plus tard ou baissez le montant.</>}</div>
              : tooHigh ? <div className="wko">⚠ <b>Montant trop élevé.</b> Le maximum est de <b>{`${spaced(max)} XOF`}</b>.</div>
                : tooLow ? <div className="wko">⚠ <b>Montant trop bas.</b> Le minimum est de <b>{`${spaced(min)} XOF`}</b>.</div> : null}
          </div>
          <div style={{ padding: amountOk ? '13px 15px 0' : '12px 15px 0' }}>
            <div className={`wlab ${amountOk ? '' : 'lock'}`}><i>2</i><span>{`CODE DE RETRAIT ${app}`}</span></div>
            {amountOk ? (
              <div className="wfield code">
                <input placeholder="••••••" aria-label="Code de retrait" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                  value={code} onChange={(e) => setCode(e.target.value.replace(/\s/g, ''))} />
              </div>
            ) : (
              <div className="wlock"><span style={{ fontSize: 14 }}>🔒</span><span>{bad || networkEmpty ? "Corrigez d'abord le montant" : "Indiquez d'abord le montant"}</span></div>
            )}
          </div>
          {amountOk && (
            <div className="wrec">
              <div><span className="l">Vous recevez sur</span><span className="v">{spacedPhone(phone.phone, network.indication)}</span></div>
              {fee > 0 && <div><span className="l">{`Frais (${fee}%)`}</span><span className="v">{`${spaced((value * fee) / 100)} XOF`}</span></div>}
            </div>
          )}
          {error && <div className="err0" style={{ margin: '9px 15px 0' }}>{error}</div>}
          {(balanceShort || networkEmpty || serverAlts.length > 0) && altNets.length > 0 && (
            <div style={{ padding: '10px 15px 0' }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#5b6785', marginBottom: 6 }}>RÉSEAUX DISPONIBLES POUR CE MONTANT</div>
              {altNets.map((n) => (
                <Press key={n.id} onClick={() => selectNetwork(n)}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 7, padding: '11px 13px', borderRadius: 12, background: '#eaeffd', border: '1.5px solid #b9cbf3', color: '#1f4fd8', fontWeight: 700, fontSize: 13.5 }}>
                  <span>{`Retirer avec ${netLabel(n)}`}</span><span>→</span>
                </Press>
              ))}
            </div>
          )}
          <div style={{ marginTop: 'auto', padding: '11px 15px 15px' }}>
            <Press className={`wbt ${amountOk && codeOk ? '' : 'off'}`} off={!amountOk || !codeOk} loading={busy} onClick={submit}>Valider le retrait</Press>
          </div>
        </form>
      </Mx>
    );
  }

  return (
    <PlatformStep title="Retrait" hint="Le compte de pari d'où retirer." platforms={platforms} loading={loading}
      notice={pendingTx && (
        <div className="err0" role="button" tabIndex={0} style={{ background: '#fff4e2', color: '#8a5b10', cursor: 'pointer' }}
          onClick={() => router.push(`/transaction/detail?id=${pendingTx.id}`)}>
          Votre dernière transaction attend d&apos;être finalisée. Finalisez-la ou annulez-la avant d&apos;en créer une nouvelle. →
        </div>
      )}
      onBack={() => router.push('/dashboard')}
      onSelect={(p) => {
        if (!localStorage.getItem('accessToken')) { window.location.href = '/login'; return; }
        setPlatform(p);
        setNetworkMax(null);
        go('betId');
      }} />
  );
}
