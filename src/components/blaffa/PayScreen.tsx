'use client';

import React, { useState } from 'react';
import { MHd, Mx, Press, appLabel, copyText, logoImg, mmss, netKey, netLabel, netStyle, spaced, spacedPhone } from './ui';

const IMG_BOX: React.CSSProperties = { background: '#fff', padding: 0, overflow: 'hidden', boxShadow: 'none' };
import type { Tx } from './TransactionDetail';

type Props = { tx: Tx; left: number | null; busy: boolean; error: string; onBack: () => void; onCancel: () => void; onPaid: () => void; sheet?: boolean };

export const payUssd = (tx: Tx) => tx.ussd_code || '';
export const isWavePay = (tx: Tx) => netKey(tx.network) === 'wave' && !!tx.payment_phone;

function Countdown({ text, left, cls }: { text: string; left: number | null; cls: string }) {
  if (left === null) return null;
  return <div className={cls}><span className="t">{`⏳ ${text}`}</span><span className="n">{mmss(left)}</span></div>;
}

const credited = (tx: Tx) => `${appLabel(tx.app)} · ${tx.user_app_id || ''}`;
const amountX = (tx: Tx) => `${spaced(tx.amount)} XOF`;

const dial = (code: string) => { window.location.href = `tel:${code.replace(/#/g, '%23')}`; };

/**
 * Android : ouvre l'app Wave (package com.wave.personal) ; Play Store si elle n'est pas installée.
 * Chrome n'ouvre que les écrans qu'une app déclare pour des liens : un intent avec le seul
 * package retombe sur le Play Store. On passe donc par https://pay.wave.com, domaine relié
 * à com.wave.personal (pay.wave.com/.well-known/assetlinks.json).
 */
const WAVE_PKG = 'com.wave.personal';
const isAndroid = () => typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
const openWave = () => {
  const store = encodeURIComponent(`https://play.google.com/store/apps/details?id=${WAVE_PKG}`);
  window.location.href = `intent://pay.wave.com/#Intent;scheme=https;package=${WAVE_PKG};S.browser_fallback_url=${store};end`;
};


/** Choisit l'écran de paiement selon le réseau (Wave, MTN, Orange, Moov). */
export default function PayScreen(props: Props) {
  const { tx } = props;
  const key = netKey(tx.network);
  if (isWavePay(tx)) return <WavePay {...props} />;
  // Réseau sans paiement par lien (payment_by_link décoché) : le client confirme sur son téléphone.
  // Connect ou SUPER PRO : même lien et même code USSD (réglages BetPay).
  if (key === 'orange' && !tx.transaction_link && tx.network?.payment_by_link === false) return payUssd(tx) ? <UssdPay {...props} /> : <PushPay {...props} />;
  if (key === 'orange' || tx.transaction_link) {
    if (key === 'orange' && !tx.transaction_link && payUssd(tx)) return <UssdPay {...props} />;
    return <LinkPay {...props} />;
  }
  if (key === 'moov' || payUssd(tx)) return payUssd(tx) ? <UssdPay {...props} /> : <PushPay {...props} />;
  return <PushPay {...props} />;
}

/* ---------------------------- Wave (maquette 10) -------------------------- */
function WavePay({ tx, left, busy, error, onBack, onCancel, sheet }: Props) {
  const [copied, setCopied] = useState(false);
  const payer = spacedPhone(tx.phone_number, tx.network?.indication);
  const target = spacedPhone(tx.payment_phone, tx.network?.indication);
  return (
    <Mx n="10" fit={!sheet}>
      {!sheet && <MHd title="Payer votre dépôt" onBack={onBack} />}
      <Countdown cls="cd" text="Temps restant pour payer" left={left} />
      <div className="pay">
        <div className="q">Envoyez exactement ce montant</div>
        <div className="amt"><div className="n">{spaced(tx.amount)}<small>FCFA</small></div><div className="ex">Ni plus, ni moins</div></div>
        <div className="numlab">AU NUMÉRO WAVE DE BLAFFA</div>
        <div className="num"><div className="v">{target}</div></div>
        <Press className={`copy ${copied ? 'done' : ''}`} onClick={async () => {
          const ok = await copyText(String(tx.payment_phone));
          // Déjà copié sur Android : le bouton vert ouvre Wave.
          if (copied && isAndroid()) { openWave(); return; }
          setCopied(ok);
        }}>
          {copied ? (isAndroid() ? 'Ouvrir Wave →' : '✓ Numéro copié !') : '⧉ Appuyez pour copier le numéro'}
        </Press>
      </div>
      <div className="steps">
        <div className="st">Comment payer</div>
        <div className={`sr ${copied ? 'done' : ''}`}><span className="n">{copied ? '✓' : '1'}</span>{copied ? <span className="x" style={{ color: '#9aa5ba' }}>Numéro copié.</span> : <span className="x">Appuyez sur <b>Copier le numéro</b> ci-dessus.</span>}</div>
        <div className="sr"><span className="n">2</span><span className="x">Ouvrez <b>Wave</b> sur le compte <span className="hl">{payer}</span></span></div>
        <div className="sr"><span className="n">3</span><span className="x">Appuyez sur <b>Transfert</b>.</span></div>
        <div className="sr"><span className="n">4</span><span className="x">Collez notre numéro et envoyez <b>{`${spaced(tx.amount)} FCFA`}</b>.</span></div>
      </div>
      <div className="warn">
        <div className="wt"><div className="bang">!</div><div className="wh">Payez uniquement depuis ce numéro</div></div>
        <div className="wnum">{payer}</div>
        <div className="wx">Depuis un <b>autre numéro</b>, votre dépôt <b>ne sera pas reconnu</b> et <b>vous ne recevrez pas votre argent</b>.</div>
      </div>
      {error && <div className="err0">{error}</div>}
      <div className="btns">
        <Press className="bt annul" off={busy} onClick={onCancel}>Annuler la demande</Press>
      </div>
    </Mx>
  );
}

/* ------------- MTN : confirmation sur le téléphone (maquette 11) ----------- */
function PushPay({ tx, left, busy, error, onBack, onCancel, sheet }: Props) {
  const st = netStyle(tx.network);
  const img = logoImg(tx.network?.image);
  const mtn = netKey(tx.network) === 'mtn';
  // Comme l'ancien code : un code à composer seulement si payment_by_ussd_code est coché sur le réseau.
  // tape_code = phrase d'instruction.
  const code = tx.network?.payment_by_ussd_code ? (tx.ussd_code || tx.network?.ussd_code || '').trim() : '';
  const note = (tx.network?.tape_code || '').trim();
  return (
    <Mx n="11" fit={!sheet}>
      <div className="mtnwrap">
        {!sheet && <MHd title={`Dépôt ${st.short}`} onBack={onBack} />}
        <Countdown cls="cdm" text="Temps pour confirmer" left={left} />
        <div className="mhero">
          <div className="mlogo" style={img ? IMG_BOX : mtn ? undefined : { background: st.bg, color: '#fff', boxShadow: 'none' }}>{img || st.text}</div>
          <h2>Confirmez sur votre téléphone</h2>
          <p>Une demande de paiement vient d&apos;être envoyée au<br /><b>{spacedPhone(tx.phone_number, tx.network?.indication)}</b></p>
        </div>
        {code && (
          <>
            <div className="ussd">
              <div className="l">COMPOSEZ CE CODE</div>
              <div className="c" style={code.length > 9 ? { fontSize: 24, wordBreak: 'break-all' } : undefined}>{code}</div>
              {mtn && <div className="then">puis tapez <span className="k">1</span> pour confirmer</div>}
            </div>
            <Press className="call" onClick={() => dial(code)}>{`📞 Composer ${code} maintenant`}</Press>
          </>
        )}
        <div className="mrecap">
          <div className="mrw"><span className="l">Montant</span><span className="v">{amountX(tx)}</span></div>
          <div className="mrw"><span className="l">Crédité sur</span><span className="v">{credited(tx)}</span></div>
        </div>
        <div className="mnote">{note || <>Votre dépôt est validé <b>dès que vous confirmez</b> avec votre code secret.</>}</div>
        {error && <div className="err0">{error}</div>}
        <Press className="mcancel" off={busy} onClick={onCancel}>Annuler la demande</Press>
      </div>
    </Mx>
  );
}

/* ------------------ Orange : Max it, ou lien (maquette 12) ----------------- */
function LinkPay({ tx, left, busy, error, onBack, onCancel, sheet }: Props) {
  const st = netStyle(tx.network);
  const img = logoImg(tx.network?.image);
  const orange = netKey(tx.network) === 'orange';
  const open = orange ? 'Ouvrir Max it' : `Payer avec ${st.short}`;
  return (
    <Mx n="12" fit={!sheet}>
      <div className="owrap">
        {!sheet && <MHd title={`Dépôt ${st.short}`} onBack={onBack} />}
        <Countdown cls="cdm" text="Temps pour confirmer" left={left} />
        <div className="ohero">
          <div className="ologo" style={img ? IMG_BOX : orange ? undefined : { background: st.bg, color: st.fg || '#fff', boxShadow: 'none' }}>{img || st.text}</div>
          <h2>{orange ? 'Confirmez dans Max it' : `Confirmez avec ${st.short}`}</h2>
          <p>{orange ? <>Votre demande de paiement vous attend dans l&apos;application <b>Max it</b>.</> : <>Votre demande de paiement <b>{netLabel(tx.network)}</b> est prête.</>}</p>
        </div>
        <div className="osteps">
          <div className="st">Comment confirmer</div>
          <div className="osr"><span className="n">1</span><span className="x">Appuyez sur <b>{open}</b>.</span></div>
          <div className="osr"><span className="n">2</span><span className="x"><b style={{ color: '#9c1f1e' }}>Ne modifiez pas le montant.</b></span></div>
          <div className="osr"><span className="n">3</span><span className="x">Appuyez sur <b>Confirmer et payer</b>.</span></div>
        </div>
        {tx.transaction_link
          ? <a style={{ display: 'block', color: '#fff', ...(orange ? {} : { background: 'linear-gradient(135deg,#1f4fd8,#24407e)', boxShadow: 'none' }) }} className="ocall" href={tx.transaction_link} target="_blank" rel="noopener noreferrer">{`${open} →`}</a>
          : <div className="ocall" style={{ background: '#9eafd0', boxShadow: 'none' }}>Préparation du paiement…</div>}
        <div className="owarn">
          <div className="owt"><div className="obang">!</div><div className="owh">Payez bien depuis ce numéro</div></div>
          <div className="ownum">{spacedPhone(tx.phone_number, tx.network?.indication)}</div>
          <div className="owx">C&apos;est le numéro que vous avez saisi. Depuis un <b>autre numéro</b>, votre dépôt <b>ne sera pas reconnu</b>.</div>
        </div>
        <div className="orecap">
          <div className="orw"><span className="l">Montant</span><span className="v">{amountX(tx)}</span></div>
          <div className="orw"><span className="l">Crédité sur</span><span className="v">{credited(tx)}</span></div>
        </div>
        {error && <div className="err0">{error}</div>}
        <Press className="ocancel" off={busy} onClick={onCancel}>Annuler la demande</Press>
      </div>
    </Mx>
  );
}

/* ------------------- Moov : code USSD préparé (maquette 13) ---------------- */
const CALL_BG: Record<string, React.CSSProperties> = {
  orange: { background: 'linear-gradient(135deg,#ff9a3d,#ef6f00)', boxShadow: '0 8px 18px rgba(239,111,0,.3)' },
};
function UssdPay({ tx, left, busy, error, onBack, onCancel, sheet }: Props) {
  const st = netStyle(tx.network);
  const img = logoImg(tx.network?.image);
  const key = netKey(tx.network);
  const moov = key === 'moov';
  // Code USSD renvoyé par le backend BetPay pour cette transaction, affiché et composé tel quel.
  const code = payUssd(tx);
  const [copied, setCopied] = useState(false);
  return (
    <Mx n="13" fit={!sheet}>
      <div className="vwrap">
        {!sheet && <MHd title={`Dépôt ${st.short}`} onBack={onBack} />}
        <Countdown cls="cdm" text="Temps pour payer" left={left} />
        <div className="vhero">
          <div className="vlogo" style={img ? IMG_BOX : moov ? undefined : { background: st.bg, color: st.fg || '#fff', boxShadow: 'none' }}>{img || st.text}</div>
          <h2>Lancez le paiement</h2>
          <p>Le code est <b>déjà prêt</b>. Vous n&apos;avez rien à taper.</p>
        </div>
        <div className="ussd">
          <div className="l">CODE DÉJÀ PRÉPARÉ</div>
          <div className="c" style={{ wordBreak: 'break-all' }}>{code}</div>
          <div className="s">Votre code secret vous sera demandé à l&apos;écran.</div>
        </div>
        <Press className="vcall" style={moov ? undefined : CALL_BG[key] || { background: 'linear-gradient(135deg,#1f4fd8,#24407e)', boxShadow: '0 8px 18px rgba(31,79,216,.27)' }} onClick={() => dial(code)}>▶ Lancer le paiement</Press>
        <Press className="vcancel" style={{ marginTop: 0, color: '#1f4fd8' }} onClick={async () => setCopied(await copyText(code))}>{copied ? '✓ Code copié' : '⧉ Copier le code'}</Press>
        <div className="vsteps">
          <div className="vsr"><span className="n">1</span><span className="x">Appuyez sur <b>Lancer le paiement</b>.</span></div>
          <div className="vsr"><span className="n">2</span><span className="x"><b style={{ color: '#9c1f1e' }}>Ne modifiez rien, surtout pas le montant.</b></span></div>
          <div className="vsr"><span className="n">3</span><span className="x">Entrez votre <b>{`code secret ${st.short}`}</b> et validez.</span></div>
        </div>
        <div className="vwarn">
          <div className="h">⚠ Payez bien depuis ce numéro</div>
          <div className="num">{spacedPhone(tx.phone_number, tx.network?.indication)}</div>
          <div className="x">Depuis un <b>autre numéro</b>, votre dépôt <b>ne sera pas reconnu</b>.</div>
        </div>
        {error && <div className="err0">{error}</div>}
        <Press className="vcancel" off={busy} onClick={onCancel}>Annuler la demande</Press>
      </div>
    </Mx>
  );
}
