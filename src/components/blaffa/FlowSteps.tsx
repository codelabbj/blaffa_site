'use client';

import React, { useEffect, useState } from 'react';
import api from '@/lib/axios';
import { formatPhoneForApi } from '@/lib/phone-format';
import {
  appendSavedIdToCache, filterIdsForPlatform, filterPhonesForNetwork,
  removeSavedIdFromCache, removeUserPhoneFromCache, upsertUserPhoneInCache,
} from '@/lib/transaction-data';
import {
  AppLike, AppLogo, IconCheck, IconBang, MHd, MPrg, Mx, NetLike, Press,
  apiErrorText, countryFlag, netKey, netLabel, netStyle, netTile, spacedPhone, appLabel,
} from './ui';

export interface SavedId { id: string; link: string; user?: string; app_name: { id: string } }
export interface SavedPhone { id: string; phone: string; network: string | number }
export interface FlowNetwork extends NetLike {
  id: string | number; country_code?: string; placeholder?: string; phone_length?: number;
  tape_code?: string | null; deposit_message?: string | null; minimum_deposit?: number | null; maximum_deposit?: number | null;
  with_fee?: boolean; fee_percent?: number | string | null; otp_required?: boolean;
}

/* 1. Plateforme */
export function PlatformStep<T extends AppLike>({ title, hint, platforms, loading, error, notice, onBack, onSelect }: {
  title: string; hint: string; platforms: T[]; loading: boolean; error?: string; notice?: React.ReactNode; onBack: () => void; onSelect: (p: T) => void;
}) {
  return (
    <Mx n="04">
      <MHd title={title} onBack={onBack} />
      <div className="prg">
        <div className="lr"><span className="l">Plateforme</span><span className="r">Étape 1/6</span></div>
        <div className="bar"><i style={{ width: '16.6%' }} /></div>
      </div>
      {error && <div className="err0">{error}</div>}
      {notice}
      <div className="ttl"><h2>Choisissez votre plateforme</h2><p>{hint}</p></div>
      <div className="bx-tiles">
        {loading && platforms.length === 0
          ? [0, 1, 2, 3].map((i) => <div key={i} className="h-[112px] rounded-[18px] skeleton-shimmer" />)
          : platforms.map((p) => (
            <Press key={p.id} className="bx-tile" onClick={() => onSelect(p)}>
              <AppLogo app={p} size={54} />
              {p.public_name || p.name}
            </Press>
          ))}
      </div>
      {!loading && platforms.length === 0 && <div className="void">Aucune plateforme disponible</div>}
    </Mx>
  );
}

/* 2. ID utilisateur */
type SearchResult = { Name?: string; UserId?: number; CurrencyId?: number };
/** Bouton « + Ajouter » des maquettes (même style que l'écran des numéros). */
const ADD_STYLE: React.CSSProperties = { display: 'block', margin: '14px 16px 0', border: '1.5px dashed #b9cbf3', background: '#eaeffd', color: '#1f4fd8', borderRadius: 15, padding: 15, textAlign: 'center', fontSize: 13.5, fontWeight: 750 };

export function BetIdStep({ flow, platform, savedIds, onSavedIds, onBack, onSelect }: {
  flow: 'Dépôt' | 'Retrait'; platform: AppLike; savedIds: SavedId[]; onSavedIds: (ids: SavedId[]) => void;
  onBack: () => void; onSelect: (betId: string) => void;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState<SearchResult | null>(null);
  const [notFound, setNotFound] = useState('');
  // Comme l'ancien écran : la liste d'abord, le champ seulement après « Ajouter un nouvel ID ».
  const [adding, setAdding] = useState(false);
  const ids = filterIdsForPlatform(savedIds as never[], platform.id) as unknown as SavedId[];
  const name = appLabel(platform);
  const betId = value.trim();

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/blaffa/id_link', { link: betId, app_name_id: platform.id });
      const saved = { ...res.data, link: res.data?.link ?? betId, app_name: res.data?.app_name ?? { id: platform.id } };
      onSavedIds(appendSavedIdToCache(saved) as unknown as SavedId[]);
      setFound(null);
      setValue('');
      setAdding(false);
      onSelect(betId);
    } catch (e) {
      setFound(null);
      setError(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!betId || busy) return;
    setError('');
    if (ids.some((i) => i.link === betId)) return onSelect(betId);
    // BetMomo n'a pas de recherche de compte
    if ([platform.name, platform.public_name].some((n) => n?.toUpperCase() === 'BETMOMO')) return save();
    setBusy(true);
    try {
      const { data } = await api.get(`/blaffa/search-user?app_id=${platform.id}&userid=${encodeURIComponent(betId)}`);
      if (!data?.UserId) setNotFound(`Aucun compte n'a été trouvé avec l'ID ${betId}.`);
      else if (data.CurrencyId !== 27) setNotFound(`Le compte ${betId} n'est pas configuré en Franc CFA (XOF - Afrique de l'Ouest).`);
      else setFound(data);
    } catch {
      setNotFound("La vérification de l'ID a échoué. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Supprimer cet identifiant ?')) return;
    try {
      await api.delete(`/blaffa/id_link/${id}`);
      onSavedIds(removeSavedIdFromCache(id) as unknown as SavedId[]);
    } catch (e) {
      setError(apiErrorText(e));
    }
  };

  return (
    <Mx n="03">
      <div className="hd"><Press as="span" className="bk" aria-label="Retour" onClick={onBack}>←</Press><h1>{`${flow} - ID Utilisateur`}</h1></div>
      <div className="step">{`2. Choisissez ou créez votre ID pour ${name}`}</div>
      {adding && (
      <form className="panel" onSubmit={submit}>
        <label htmlFor="bx-betid">Nouvel identifiant</label>
        <div className="inp"><span className="ii">⚑</span>
          <input id="bx-betid" placeholder="Entrez votre ID" inputMode="numeric" autoComplete="off" autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <div className="hint">Le système recherchera automatiquement le compte.</div>
        <div className="btns">
          <Press className="bt annul" onClick={() => { setValue(''); setError(''); setAdding(false); }}>Annuler</Press>
          <Press className="bt enr" loading={busy && !found} onClick={submit}>Enregistrer</Press>
        </div>
      </form>
      )}
      {error && <div className="err0">{error}</div>}
      {!adding && ids.length > 0 && (
        <>
          <div className="sv">Vos IDs sauvegardés</div>
          <div className="liste">
            {ids.map((id) => (
              <Press key={id.id} className="row" onClick={() => onSelect(id.link)}>
                <span className="n">{id.link}</span>
                <Press as="span" className="x" aria-label="Supprimer" onClick={(e) => { e.stopPropagation(); remove(id.id); }}>✕</Press>
              </Press>
            ))}
          </div>
        </>
      )}
      {!adding && (
        <Press className="add" style={ADD_STYLE} onClick={() => { setError(''); setAdding(true); }}>+ Ajouter un nouvel ID</Press>
      )}
      {(found || notFound) && (
        <div className="dim" role="dialog" aria-modal="true" onClick={() => { setFound(null); setNotFound(''); }}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            {found ? (
              <>
                <div className="chk"><IconCheck /></div>
                <h3>Compte trouvé</h3>
                <div className="sb">Vérifiez que c&apos;est bien votre compte.</div>
                <div className="mp">
                  <div className="mr"><span className="l">Nom</span><span className="v">{found.Name}</span></div>
                  <div className="mr"><span className="l">Devise</span><span className="v">{found.CurrencyId}</span></div>
                  <div className="mr"><span className="l">UserID</span><span className="v">{found.UserId}</span></div>
                </div>
                <div className="mbt">
                  <Press className="bt annul" onClick={() => setFound(null)}>Annuler</Press>
                  <Press className="bt enr" loading={busy} onClick={save}>Confirmer</Press>
                </div>
              </>
            ) : (
              <>
                <div className="chk" style={{ background: 'linear-gradient(145deg,#f3615c,#e0393e)', boxShadow: '0 0 0 8px #fdecec' }}><IconBang /></div>
                <h3>Compte non trouvé</h3>
                <div className="sb">{notFound}</div>
                <div className="mbt"><Press className="bt enr" onClick={() => setNotFound('')}>J&apos;ai compris</Press></div>
              </>
            )}
          </div>
        </div>
      )}
    </Mx>
  );
}

/* 3. Réseau */
const NET_CLASS: Record<string, string> = { wave: 'wave', orange: 'or', mtn: 'mtn', moov: 'moov' };
export function NetworkStep({ flow, networks, lastUsedId, onBack, onSelect }: {
  flow: 'Dépôt' | 'Retrait'; networks: FlowNetwork[]; lastUsedId?: string | null; onBack: () => void; onSelect: (n: FlowNetwork) => void;
}) {
  const deposit = flow === 'Dépôt';
  const named = networks.filter((n) => netLabel(n).trim());
  return (
    <Mx n="04" fit>
      <MHd title={flow} onBack={onBack} />
      <MPrg label={deposit ? 'Paiement' : 'Réception'} step={3} />
      <div className="ttl"><h2>{deposit ? 'Moyen de paiement' : 'Moyen de réception'}</h2>
        <p>{deposit ? 'Le réseau Mobile Money avec lequel vous payez.' : 'Le réseau Mobile Money sur lequel vous recevez.'}</p></div>
      <div className="panel">
        {named.map((n) => {
          const cls = NET_CLASS[netKey(n)] || null;
          const tile = netTile(n, cls, 12);
          return (
            <Press key={n.id} className="row" onClick={() => onSelect(n)}>
              <div className={`lg ${cls || ''}`} style={tile.style}>{tile.text}</div>
              <div className="m"><div className="n">{netLabel(n)}</div><div className="s">{deposit ? netStyle(n).sub : netStyle(n).sub.replace('Paiement par ', '')}</div></div>
              {lastUsedId === String(n.id) && <span className="bg">DERNIER UTILISÉ</span>}<span className="chev">›</span>
            </Press>
          );
        })}
        {named.length === 0 && <div className="void">Aucun réseau disponible</div>}
      </div>
      <div className="tip"><span className="q">?</span><span>{deposit
        ? "Choisissez le réseau du numéro depuis lequel l'argent va partir."
        : "Choisissez le réseau du numéro sur lequel vous recevrez l'argent."}</span></div>
    </Mx>
  );
}

/* 4. Numéro */
export function PhoneStep({ flow, network, phones, onPhones, onBack, onAdd, onEdit, onSelect }: {
  flow: 'Dépôt' | 'Retrait'; network: FlowNetwork; phones: SavedPhone[]; onPhones: (p: SavedPhone[]) => void;
  onBack: () => void; onAdd: () => void; onEdit: (p: SavedPhone) => void; onSelect: (p: SavedPhone) => void;
}) {
  const [error, setError] = useState('');
  const list = filterPhonesForNetwork(phones, network.id);
  const remove = async (id: string) => {
    if (!window.confirm('Supprimer ce numéro ?')) return;
    try {
      await api.delete(`/blaffa/user-phone/${id}/`);
      onPhones(removeUserPhoneFromCache(id) as SavedPhone[]);
    } catch (e) {
      setError(apiErrorText(e));
    }
  };
  return (
    <Mx n="05">
      <MHd title={flow} onBack={onBack} />
      <MPrg label="Numéro" step={4} />
      <div className="ttl"><h2>{flow === 'Dépôt' ? 'Numéro de paiement' : 'Numéro de réception'}</h2>
        <p>{`Le numéro ${netLabel(network)} qui va ${flow === 'Dépôt' ? 'payer' : 'recevoir'}.`}</p></div>
      {error && <div className="err0" style={{ margin: '0 16px 12px' }}>{error}</div>}
      {list.length > 0 && (
        <div className="panel">
          {list.map((p) => (
            <Press key={p.id} className="row" onClick={() => onSelect(p)}>
              <div className="ph">☎</div><div className="num">{spacedPhone(p.phone, network.indication)}</div>
              <Press className="del" aria-label="Modifier" style={{ color: '#1f4fd8', boxShadow: '0 1px 3px rgba(31,79,216,.16)', marginRight: 8 }} onClick={(e) => { e.stopPropagation(); onEdit(p); }}>✎</Press>
              <Press className="del" aria-label="Supprimer" onClick={(e) => { e.stopPropagation(); remove(p.id); }}>🗑</Press>
            </Press>
          ))}
        </div>
      )}
      <Press className="add" onClick={onAdd}>+ Ajouter un numéro</Press>
    </Mx>
  );
}

const LOCAL_LENGTH: Record<string, number> = { '225': 10, '229': 10, '226': 8, '228': 8, '223': 8, '227': 8, '221': 9 };

export function AddPhoneStep({ flow, network, edit, onPhones, onBack, onAdded }: {
  flow: 'Dépôt' | 'Retrait'; network: FlowNetwork; edit?: SavedPhone | null; onPhones: (p: SavedPhone[]) => void; onBack: () => void; onAdded: () => void;
}) {
  const [digits, setDigits] = useState(() => (edit ? localPhone(edit.phone, network.indication) : ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const code = String(network.indication || '').replace(/\D/g, '');
  const length = LOCAL_LENGTH[code] || network.phone_length || 10;
  useEffect(() => setError(''), [digits]);
  const ready = digits.length === length;

  const submit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    try {
      // Sans indicatif saisi : on l'ajoute toujours (formatPhoneForApi l'ignore si le numéro commence par le même code)
      const phone = digits.startsWith(code) ? `${code}${digits}` : formatPhoneForApi(digits, code);
      const res = edit
        ? await api.patch(`/blaffa/user-phone/${edit.id}/`, { phone })
        : await api.post('/blaffa/user-phone/', { phone, network: network.id });
      onPhones(upsertUserPhoneInCache(res.data) as SavedPhone[]);
      onAdded();
    } catch (err) {
      setError(apiErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Mx n="06">
      <MHd title={flow} onBack={onBack} />
      <MPrg label="Numéro" step={4} />
      <div className="ttl"><h2>{edit ? 'Modifier le numéro' : 'Nouveau numéro'}</h2><p>{`Numéro ${netLabel(network)} à enregistrer.`}</p></div>
      <form className="panel" onSubmit={submit}>
        <label htmlFor="bx-phone">Numéro de téléphone</label>
        <div className="line">
          <div className="pfx">{`${countryFlag(code)} ${code ? `+${code}` : ''}`}</div>
          <div className="inp on">
            <input id="bx-phone" type="tel" inputMode="numeric" autoFocus autoComplete="tel-national"
              placeholder="Ex : 07 07 07 07 07"
              value={digits.replace(/(\d{2})(?=\d)/g, '$1 ')}
              onChange={(e) => {
                let d = e.target.value.replace(/\D/g, '');
                // numéro collé avec son indicatif
                if (d.length > length && code && d.startsWith(code)) d = d.slice(code.length);
                setDigits(d.slice(0, length));
              }} />
          </div>
        </div>
        <div className="hint">{`${length} chiffres, sans l'indicatif.`}</div>
        {error && <div className="err0" style={{ margin: '10px 0 0' }}>{error}</div>}
        <div className="btns"><Press className="bt annul" onClick={onBack}>Annuler</Press><Press className={`bt enr ${ready ? '' : 'off'}`} off={!ready} loading={busy} onClick={submit}>Enregistrer</Press></div>
      </form>
    </Mx>
  );
}

const LAST_NETWORK_KEY = 'blaffa_last_network_';
export const getLastNetwork = (flow: string) => { try { return localStorage.getItem(LAST_NETWORK_KEY + flow); } catch { return null; } };
export const setLastNetwork = (flow: string, id: string | number) => { try { localStorage.setItem(LAST_NETWORK_KEY + flow, String(id)); } catch { /* stockage indisponible */ } };

/** Numéro sans indicatif, comme attendu par POST /blaffa/transaction. */
export function localPhone(phone: string, indication?: string | null): string {
  const digits = phone.replace(/\D/g, '');
  const code = String(indication || '').replace(/\D/g, '');
  return code && digits.startsWith(code) ? digits.slice(code.length) : digits;
}
