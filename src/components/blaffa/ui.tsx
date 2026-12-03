'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/* ------------------------------ Formats ------------------------------ */

export function spaced(amount: number | string | null | undefined): string {
  const n = Math.round(Number(amount ?? 0));
  if (!Number.isFinite(n)) return '0';
  return String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

const INDICATIONS = ['225', '226', '229', '228', '221', '223', '227', '224', '237', '241', '242', '243', '233', '234'];

/** « 2250758920922 » → « +225 07 58 92 09 22 » */
export function spacedPhone(phone?: string | null, indication?: string | null): string {
  let digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  let code = String(indication || '').replace(/\D/g, '');
  if (code && digits.startsWith(code) && digits.length > 10) digits = digits.slice(code.length);
  else if (!code && digits.length > 10) {
    code = INDICATIONS.find((c) => digits.startsWith(c)) || '';
    if (code) digits = digits.slice(code.length);
  }
  const local = digits.length % 2 ? digits.replace(/^(\d)(?=(\d{2})+$)/, '$1 ').replace(/(\d{2})(?=\d)/g, '$1 ') : digits.replace(/(\d{2})(?=\d)/g, '$1 ');
  return code ? `+${code} ${local}` : local;
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const two = (n: number) => String(n).padStart(2, '0');

/** « 26 nov. 2026 · 09:17 » */
export function receiptDate(iso?: string | null): string {
  const d = new Date(iso || '');
  if (Number.isNaN(d.getTime())) return '—';
  return `${two(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()} · ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** « 26 nov., 09:17 » */
export function shortDate(iso?: string | null): string {
  const d = new Date(iso || '');
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function countryFlag(indication?: string | null): string {
  const flags: Record<string, string> = {
    '226': '🇧🇫', '225': '🇨🇮', '223': '🇲🇱', '221': '🇸🇳', '228': '🇹🇬', '229': '🇧🇯', '237': '🇨🇲', '224': '🇬🇳',
    '241': '🇬🇦', '242': '🇨🇬', '243': '🇨🇩', '227': '🇳🇪', '233': '🇬🇭', '234': '🇳🇬',
  };
  return flags[String(indication || '').replace(/\D/g, '')] || '🌍';
}

/* --------------------- Statut & compte à rebours --------------------- */

export type TxState = 'ok' | 'pending' | 'failed';

export function txState(status?: string | null): TxState {
  const s = String(status || '').toLowerCase();
  if (['accept', 'completed', 'success', 'successful'].includes(s)) return 'ok';
  if (['pending', 'init_payment', 'payment_init_success', 'en attente', 'processing', 'wait_payment_vali', 'approve', 'admin_validate', 'bizao_validation', 'xbet_payment_init_success'].includes(s)) return 'pending';
  return 'failed';
}

export const PAY_WINDOW_SECONDS = 300;

interface Expirable { status?: string; created_at?: string; seconds_left?: number | null }

/** Instant (horloge locale) où le délai de paiement se termine. */
export function payDeadline(tx?: Expirable | null): number | null {
  if (!tx || txState(tx.status) !== 'pending') return null;
  if (typeof tx.seconds_left === 'number') return Date.now() + tx.seconds_left * 1000;
  const created = new Date(tx.created_at || '').getTime();
  return Number.isNaN(created) ? null : created + PAY_WINDOW_SECONDS * 1000;
}

/** Secondes restantes avant `deadline`, mises à jour chaque seconde. */
export function useCountdown(deadline: number | null): number | null {
  const compute = useCallback(() => (deadline == null ? null : Math.max(0, Math.ceil((deadline - Date.now()) / 1000))), [deadline]);
  const [left, setLeft] = useState<number | null>(compute);
  useEffect(() => {
    setLeft(compute());
    if (deadline == null) return;
    const id = setInterval(() => {
      const v = compute();
      setLeft(v);
      if (v === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [deadline, compute]);
  return left;
}

export const mmss = (s: number | null | undefined) => `${two(Math.floor((s || 0) / 60))}:${two((s || 0) % 60)}`;

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      el.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/* ------------------------------- Écran ------------------------------- */

/** `fit` : réduit légèrement l'écran pour que tout tienne sans défiler. */
export function BxScreen({ children, fit, className = '' }: { children: React.ReactNode; fit?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !fit) return;
    let raf = 0;
    const apply = () => {
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return; // clavier ouvert : on ne bouge rien
      const prev = el.style.zoom;
      el.style.zoom = '1';
      const natural = el.scrollHeight;
      const z = Math.max(0.74, Math.min(1, window.innerHeight / natural));
      el.style.zoom = z > 0.995 ? '1' : z.toFixed(3);
      el.style.maxWidth = z > 0.995 ? '' : `${Math.round(430 / z)}px`;
      if (prev !== el.style.zoom) window.scrollTo(0, 0);
    };
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(apply); };
    apply();
    const mo = new MutationObserver(schedule);
    mo.observe(el, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    return () => { cancelAnimationFrame(raf); mo.disconnect(); window.removeEventListener('resize', schedule); };
  }, [fit]);
  return (
    <div className={`bx ${className}`}>
      <div className="bx-in" ref={ref}>{children}</div>
    </div>
  );
}

/* ---------------- Écrans repris des maquettes (maquettes.css) ---------------- */

/** Écran `n` des maquettes. `fit` : réduit légèrement pour que tout tienne sans défiler. */
export function Mx({ n, fit, cls = '', children }: { n: string; fit?: boolean; cls?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !fit) return;
    let raf = 0;
    const apply = () => {
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return; // clavier ouvert : on ne bouge rien
      el.style.zoom = '1';
      el.style.minHeight = '';
      const z = Math.max(0.85, Math.min(1, window.innerHeight / el.scrollHeight));
      const full = z > 0.995;
      el.style.zoom = full ? '1' : z.toFixed(3);
      el.style.maxWidth = full ? '' : `${Math.round(430 / z)}px`;
      el.style.minHeight = full ? '' : `${Math.floor(window.innerHeight / z)}px`;
    };
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(apply); };
    apply();
    const mo = new MutationObserver(schedule);
    mo.observe(el, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    return () => { cancelAnimationFrame(raf); mo.disconnect(); window.removeEventListener('resize', schedule); };
  }, [fit, n]);
  return <div className={`mx m${n}`}><div className={`phone ${cls}`} ref={ref}>{children}</div></div>;
}

type PressProps = React.HTMLAttributes<HTMLElement> & { off?: boolean; loading?: boolean; as?: 'div' | 'span' };
/** Zone cliquable sans style propre : l'aspect vient entièrement de la maquette. */
export function Press({ off, loading, onClick, children, as: Tag = 'div', ...rest }: PressProps) {
  const dead = off || loading;
  return (
    <Tag {...rest} role="button" tabIndex={0} aria-disabled={dead || undefined}
      onClick={(e: React.MouseEvent<HTMLElement>) => { if (!dead) onClick?.(e); }}
      onKeyDown={(e: React.KeyboardEvent) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent('click', { bubbles: true })); } }}>
      {loading ? <span className="mspin" /> : children}
    </Tag>
  );
}

export function MHd({ title, onBack }: { title: string; onBack?: () => void }) {
  return <div className="hd"><Press className="bk" aria-label="Retour" onClick={onBack}>←</Press><h1>{title}</h1></div>;
}

export function MPrg({ label, step, bar = 'bar' }: { label: string; step: number; bar?: string }) {
  return (
    <div className="prg">
      <div className="lr"><span className="l">{label}</span><span className="r">{`Étape ${step}/6`}</span></div>
      <div className={bar}><i style={step === 5 && bar === 'pbar' ? { width: '83%' } : undefined} /></div>
    </div>
  );
}

export function BxHeader({ title, onBack }: { title: React.ReactNode; onBack?: () => void }) {
  return (
    <div className="bx-hd">
      <button type="button" className="bx-bk bx-press" aria-label="Retour" onClick={onBack}>←</button>
      <h1>{title}</h1>
    </div>
  );
}

export function BxProgress({ label, step, total = 6 }: { label: string; step: number; total?: number }) {
  return (
    <div className="bx-prg">
      <div><span className="l">{label}</span><span className="r">Étape {step}/{total}</span></div>
      <div className="bx-bar"><i style={{ width: `${(step / total) * 100}%` }} /></div>
    </div>
  );
}

export function BxTitle({ title, hint }: { title: React.ReactNode; hint?: React.ReactNode }) {
  return <div className="bx-ttl"><h2>{title}</h2>{hint && <p>{hint}</p>}</div>;
}

export function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />;
}

type BtProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: string; loading?: boolean };
export function Bt({ tone = 'prim', loading, disabled, children, className = '', ...rest }: BtProps) {
  return (
    <button type="button" {...rest} disabled={disabled || loading} className={`bx-bt bx-press ${tone} ${className}`}>
      {loading ? <Spinner /> : children}
    </button>
  );
}

/* ------------------------------- Icônes ------------------------------ */

const svg = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
export const IconIn = () => <svg {...svg} strokeWidth="2.4"><line x1="17" y1="7" x2="7" y2="17" /><polyline points="17 17 7 17 7 7" /></svg>;
export const IconOut = () => <svg {...svg} strokeWidth="2.4"><line x1="7" y1="17" x2="17" y2="7" /><polyline points="7 7 17 7 17 17" /></svg>;
export const IconCoupon = () => <svg {...svg} strokeWidth="2.1"><path d="M3 9.5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2V10a2 2 0 0 0 0 4v.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V14a2 2 0 0 0 0-4z" /><line x1="12" y1="8" x2="12" y2="16" strokeDasharray="1.5 2.5" /></svg>;
export const IconCheck = () => <svg {...svg}><polyline points="20 6 9 17 4 12" /></svg>;
export const IconClock = () => <svg {...svg}><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></svg>;
export const IconBang = () => <svg {...svg}><line x1="12" y1="7" x2="12" y2="13" /><line x1="12" y1="17" x2="12" y2="17" /></svg>;

/* ------------------------------- Logos ------------------------------- */

export interface NetLike { id?: string | number; name?: string; public_name?: string; image?: string | null; indication?: string | null }
export interface AppLike { id?: string; name?: string; public_name?: string; image?: string | null }

/** « WAVE CI » → « Wave CI » (comme sur les maquettes) */
export const netLabel = (n?: NetLike | null) =>
  (n?.public_name || n?.name || '').split(' ').map((w) => (w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join(' ');
export const appLabel = (a?: AppLike | null) => (a?.public_name || a?.name || '').toUpperCase();

const NET_STYLE: Record<string, { bg: string; fg?: string; text: string; sub: string; short: string }> = {
  wave: { bg: '#1ec8f5', text: '〜', sub: 'Paiement par Wave', short: 'Wave' },
  orange: { bg: '#ff7a00', text: 'OM', sub: 'Orange Money', short: 'Orange' },
  mtn: { bg: '#ffcc00', fg: '#4a3b00', text: 'MTN', sub: 'MTN Mobile Money', short: 'MTN' },
  moov: { bg: '#ee6c2d', text: 'MO', sub: 'Moov Money', short: 'Moov' },
};
export const netKey = (n?: NetLike | null) => String(n?.name || '').toLowerCase();
export const netStyle = (n?: NetLike | null) =>
  NET_STYLE[netKey(n)] || { bg: '#1f4fd8', text: netLabel(n).slice(0, 2).toUpperCase(), sub: 'Mobile Money', short: netLabel(n) };

const mediaUrl = (src?: string | null) => {
  if (!src) return null;
  return /^https?:|^data:/.test(src) ? src : `https://api.blaffa.net/${src.replace(/^\//, '')}`;
};

/* Pastilles des maquettes : [rayon, taille du texte, ombre] selon la taille */
function Logo({ bg, fg = '#fff', text, size, radius, font, img }: { bg: string; fg?: string; text: string; size: number; radius?: number; font?: number; img?: string | null }) {
  const src = mediaUrl(img);
  return (
    <span className="bx-lg" style={{ width: size, height: size, borderRadius: radius ?? Math.round(size * 0.3), background: src ? '#fff' : bg, color: fg, fontSize: font ?? Math.max(8, Math.round(size * 0.3)) }}>{src ? <img src={src} alt="" /> : text}</span>
  );
}
type LogoSize = { size?: number; radius?: number; font?: number };
export function NetLogo({ network, size = 44, ...rest }: { network?: NetLike | null } & LogoSize) {
  const s = netStyle(network);
  return <Logo bg={s.bg} fg={s.fg} text={s.text} size={size} img={network?.image} {...rest} />;
}
/** Pastilles des maquettes : classe (.w, .x…) quand elle existe, sinon couleur en ligne. */
/** Logo envoyé par le serveur, posé dans la pastille à la place des initiales. */
const IMG_STYLE: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit', display: 'block' };
const IMG_TILE: React.CSSProperties = { background: '#fff', padding: 0, overflow: 'hidden' };
export function logoImg(src?: string | null): React.ReactNode | null {
  const u = mediaUrl(src);
  return u ? <img src={u} alt="" style={IMG_STYLE} /> : null;
}
export function netTile(n: NetLike | null | undefined, cls: string | null, font = 9): { text: React.ReactNode; style?: React.CSSProperties } {
  const img = logoImg(n?.image);
  if (img) return { text: img, style: IMG_TILE };
  const st = netStyle(n);
  return { text: st.text, style: cls ? undefined : { background: st.bg, color: st.fg || '#fff', fontSize: font } };
}
export const appTile = (a?: AppLike | null): { text: React.ReactNode; style?: React.CSSProperties } => {
  const img = logoImg(a?.image);
  if (img) return { text: img, style: IMG_TILE };
  const name = appLabel(a);
  return { text: APP_TEXT[name] || name.slice(0, 2), style: name === 'BETWINNER' ? { background: '#1d4b37' } : undefined };
};
const APP_TEXT: Record<string, string> = { BETWINNER: 'BW', MELBET: 'MB', BETMOMO: 'BM' };
export function AppLogo({ app, size = 44, ...rest }: { app?: AppLike | null } & LogoSize) {
  const name = appLabel(app);
  return <Logo bg="#0a3a73" text={APP_TEXT[name] || name.slice(0, 2)} size={size} img={app?.image} {...rest} />;
}

/* ----------------------------- Fenêtres ------------------------------ */

export function BxModal({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="bx-dim" onClick={onClose} role="dialog" aria-modal="true">
      <div className="bx-modal" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export function BxSheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="bx-dim bottom" onClick={onClose} role="dialog" aria-modal="true">
      <div className="bx-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="bx-grab" />
        {children}
      </div>
    </div>
  );
}

/** Image, vidéo ou lien YouTube configuré dans l'admin. */
export function HelpMedia({ src }: { src: string }) {
  const url = mediaUrl(src) || '';
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/);
  return (
    <div className="bx-media media">
      {yt ? <iframe src={`https://www.youtube.com/embed/${yt[1]}`} allowFullScreen title="Aide" />
        : /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url) ? <video src={url} controls playsInline />
          // eslint-disable-next-line @next/next/no-img-element
          : <img src={url} alt="" />}
    </div>
  );
}

/** Message d'erreur lisible à partir d'une réponse de l'API. */
export function apiErrorText(error: unknown): string {
  const res = (error as { response?: { status?: number; data?: unknown } })?.response;
  if (!res) return 'Connexion impossible. Vérifiez votre réseau et réessayez.';
  const { status, data } = res;
  if (status === 401) return 'Votre session a expiré. Reconnectez-vous.';
  if (status && status >= 500) return 'Le serveur ne répond pas. Réessayez dans un instant.';
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (obj.error_time_message) return `Patientez encore ${String(Array.isArray(obj.error_time_message) ? obj.error_time_message[0] : obj.error_time_message)} avant une nouvelle transaction.`;
    const parts = Object.entries(obj)
      .filter(([k]) => !['code', 'success', 'type_trans', 'supported_types'].includes(k))
      .map(([, v]) => (Array.isArray(v) ? v[0] : v))
      .filter((v): v is string => typeof v === 'string');
    if (parts.length) return parts.join('\n');
  }
  return 'Une erreur est survenue. Réessayez.';
}
