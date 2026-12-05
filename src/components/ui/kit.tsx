'use client';

/**
 * Blaffa UI kit — composants partagés de la refonte.
 * Couleurs via variables CSS (--ink, --soft-surface, --ok…) définies dans
 * globals.css : elles basculent seules en mode sombre (data-theme="dark").
 */

import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/* Format                                                              */
/* ------------------------------------------------------------------ */

export function formatXof(amount: number | string | null | undefined): string {
  const n = Number(amount ?? 0);
  if (!Number.isFinite(n)) return `${amount ?? ''} FCFA`;
  return `${Math.round(Math.abs(n)).toLocaleString('fr-FR').replace(/ | /g, ' ')} FCFA`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const sameDay = d.toDateString() === now.toDateString();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (sameDay) return `Aujourd'hui, ${time}`;
  if (d.toDateString() === y.toDateString()) return `Hier, ${time}`;
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}, ${time}`;
}

/* ------------------------------------------------------------------ */
/* Statuts de transaction                                              */
/* ------------------------------------------------------------------ */

export type StatusTone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral';

export function getStatusMeta(status?: string | null): { label: string; tone: StatusTone } {
  const s = String(status || '').toLowerCase();
  if (['accept', 'completed', 'success', 'successful'].includes(s)) return { label: 'Réussi', tone: 'ok' };
  if (['pending', 'en attente', 'processing', 'init_payment'].includes(s)) return { label: 'En cours', tone: 'warn' };
  if (s === 'payment_init_success') return { label: 'Paiement initié', tone: 'info' };
  if (['error', 'failed', 'reject', 'rejected'].includes(s)) return { label: 'Échoué', tone: 'bad' };
  if (['cancel', 'canceled', 'cancelled'].includes(s)) return { label: 'Annulé', tone: 'neutral' };
  if (s === 'expired' || s === 'timeout') return { label: 'Expiré', tone: 'neutral' };
  return { label: status ? String(status) : '—', tone: 'neutral' };
}

const toneClass: Record<StatusTone, string> = {
  ok: 'bg-[var(--ok-tint)] text-[var(--ok)]',
  warn: 'bg-[var(--warn-tint)] text-[var(--warn)]',
  bad: 'bg-[var(--bad-tint)] text-[var(--bad)]',
  info: 'bg-[var(--info-tint)] text-[var(--info)]',
  neutral: 'bg-[var(--soft-muted)] text-[var(--ink-2)]',
};

export function StatusPill({ status, className }: { status?: string | null; className?: string }) {
  const { label, tone } = getStatusMeta(status);
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold', toneClass[tone], className)}>
      <span className={cn('h-1.5 w-1.5 rounded-full bg-current', tone === 'warn' && 'animate-pulse')} />
      {label}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Mise en page                                                        */
/* ------------------------------------------------------------------ */

/** Fond d'écran standard de la refonte. */
export function Screen({ children, className }: { children: React.ReactNode; className?: string }) {
  // Même largeur que les autres écrans (430 px centrés) : sur PC la page ne prend pas toute la largeur.
  return <div className={cn('min-h-screen bg-[var(--soft-bg)] text-[var(--ink)]', className)}><div className="mx-auto w-full max-w-[430px]">{children}</div></div>;
}

/** En-tête sticky : retour + titre + action à droite. */
export function PageHeader({
  title,
  subtitle,
  onBack,
  backHref,
  hideBack,
  right,
  large,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onBack?: () => void;
  backHref?: string;
  hideBack?: boolean;
  right?: React.ReactNode;
  large?: boolean;
}) {
  const router = useRouter();
  const back = () => {
    if (onBack) return onBack();
    if (backHref) return router.push(backHref);
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.push('/dashboard');
  };
  return (
    <header className="sticky top-0 z-40 bg-[var(--soft-bg)]/90 backdrop-blur-md pt-[env(safe-area-inset-top)]">
      {large && hideBack ? (
        /* Page d'onglet : titre collé en haut, comme l'accueil (pas de ligne vide). */
        <div className="flex items-start gap-3 px-5 pb-3 pt-5">
          <div className="min-w-0 flex-1 animate-soft-rise">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-[var(--ink-2)]">{subtitle}</p>}
          </div>
          {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
        </div>
      ) : (<>
      <div className="flex h-14 items-center gap-2 px-4">
        {!hideBack && (
          <button
            type="button"
            onClick={back}
            aria-label="Retour"
            className="soft-press -ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--soft-surface)] text-[var(--ink)] shadow-[var(--soft-shadow)]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {!large && (
          <div className="min-w-0 flex-1 text-center pr-10 [&:has(+div)]:pr-0">
            <h1 className="truncate text-[17px] font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="truncate text-xs text-[var(--ink-3)]">{subtitle}</p>}
          </div>
        )}
        {large && <div className="flex-1" />}
        {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
      </div>
      {large && (
        <div className="px-5 pb-3 pt-1 animate-soft-rise">
          <h1 className="text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-[var(--ink-2)]">{subtitle}</p>}
        </div>
      )}
      </>)}
    </header>
  );
}

export function SectionTitle({ children, action, className }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 flex items-center justify-between px-1', className)}>
      <h2 className="text-[15px] font-semibold tracking-tight text-[var(--ink)]">{children}</h2>
      {action}
    </div>
  );
}

export function Card({ children, className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('rounded-[22px] border border-[var(--soft-line)] bg-[var(--soft-surface)] shadow-[var(--soft-shadow)]', className)} {...rest}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Boutons                                                             */
/* ------------------------------------------------------------------ */

type BtnVariant = 'primary' | 'soft' | 'ghost' | 'danger' | 'dangerSoft' | 'outline';
const btnVariant: Record<BtnVariant, string> = {
  primary: 'bg-[#1f4fd8] text-white shadow-[0_8px_20px_-8px_rgba(31,79,216,0.55)] hover:bg-[#24407e]',
  soft: 'bg-[var(--info-tint)] text-[var(--info)]',
  ghost: 'bg-transparent text-[var(--ink-2)] hover:bg-[var(--soft-muted)]',
  danger: 'bg-[var(--bad)] text-white',
  dangerSoft: 'bg-[var(--bad-tint)] text-[var(--bad)]',
  outline: 'border border-[var(--soft-line)] bg-[var(--soft-surface)] text-[var(--ink)]',
};

export const PrimaryButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; loading?: boolean; icon?: React.ReactNode }
>(({ className, variant = 'primary', loading, icon, children, disabled, ...props }, ref) => (
  <button
    ref={ref}
    disabled={disabled || loading}
    className={cn(
      'soft-press inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold disabled:opacity-50 disabled:shadow-none',
      btnVariant[variant],
      className,
    )}
    {...props}
  >
    {loading ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : icon}
    {children}
  </button>
));
PrimaryButton.displayName = 'PrimaryButton';

/* ------------------------------------------------------------------ */
/* Ligne de liste générique                                            */
/* ------------------------------------------------------------------ */

export function ListRow({
  icon,
  title,
  subtitle,
  right,
  onClick,
  chevron,
  className,
  danger,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  onClick?: () => void;
  chevron?: boolean;
  className?: string;
  danger?: boolean;
}) {
  const Comp: any = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors',
        onClick && 'active:bg-[var(--soft-muted)]',
        className,
      )}
    >
      {icon}
      <div className="min-w-0 flex-1">
        <div className={cn('truncate text-[15px] font-medium', danger ? 'text-[var(--bad)]' : 'text-[var(--ink)]')}>{title}</div>
        {subtitle && <div className="truncate text-[13px] text-[var(--ink-3)]">{subtitle}</div>}
      </div>
      {right}
      {chevron && <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-3)]" />}
    </Comp>
  );
}

const tileTone = {
  ok: 'bg-[var(--ok-tint)] text-[var(--ok)]',
  bad: 'bg-[var(--bad-tint)] text-[var(--bad)]',
  warn: 'bg-[var(--warn-tint)] text-[var(--warn)]',
  info: 'bg-[var(--info-tint)] text-[var(--info)]',
  violet: 'bg-[var(--violet-tint)] text-[var(--violet)]',
  neutral: 'bg-[var(--soft-muted)] text-[var(--ink-2)]',
} as const;
export type TileTone = keyof typeof tileTone;

export function IconTile({ children, tone = 'info', size = 44, className }: { children: React.ReactNode; tone?: TileTone; size?: number; className?: string }) {
  return (
    <div
      className={cn('flex shrink-0 items-center justify-center rounded-[14px]', tileTone[tone], className)}
      style={{ width: size, height: size }}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Transaction                                                         */
/* ------------------------------------------------------------------ */

export interface TxLike {
  amount: number;
  type_trans: string;
  status: string;
  created_at: string;
  app?: { public_name?: string; name?: string } | null;
  network?: { public_name?: string; name?: string } | null;
  total_crypto?: string | number;
  crypto?: { symbol?: string; name?: string; logo?: string } | null;
}

export function TransactionRow({ tx, onClick, index = 0 }: { tx: TxLike; onClick?: () => void; index?: number }) {
  const isDeposit = tx.type_trans === 'deposit' || tx.type_trans === 'buy';
  const isCrypto = !!tx.crypto;
  const title = isCrypto
    ? `${tx.type_trans === 'buy' ? 'Achat' : 'Vente'} ${tx.crypto?.symbol ?? ''}`
    : isDeposit ? 'Dépôt' : 'Retrait';
  const where = tx.app?.public_name || tx.app?.name;
  const { tone } = getStatusMeta(tx.status);
  const amountColor = tone === 'bad' || tone === 'neutral' ? 'text-[var(--ink-3)] line-through decoration-1' : isDeposit ? 'text-[var(--ok)]' : 'text-[var(--ink)]';

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors active:bg-[var(--soft-muted)] animate-soft-rise"
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      {isCrypto && tx.crypto?.logo ? (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[var(--soft-muted)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={tx.crypto.logo} alt="" className="h-7 w-7 object-contain" />
        </div>
      ) : (
        <IconTile tone={isDeposit ? 'ok' : 'bad'}>
          {isDeposit ? <ArrowDownLeft className="h-5 w-5" strokeWidth={2.2} /> : <ArrowUpRight className="h-5 w-5" strokeWidth={2.2} />}
        </IconTile>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-[var(--ink)]">
          {title}
          {where && <span className="font-normal text-[var(--ink-3)]"> · {where}</span>}
        </div>
        <div className="truncate text-[12.5px] text-[var(--ink-3)]">{formatShortDate(tx.created_at)}</div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <div className={cn('text-[15px] font-semibold tabular-nums', amountColor)}>
          {isCrypto ? `${tx.total_crypto ?? ''} ${tx.crypto?.symbol ?? ''}` : `${isDeposit ? '+' : '−'} ${formatXof(tx.amount)}`}
        </div>
        <StatusPill status={tx.status} />
      </div>
    </button>
  );
}

export function TransactionRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="divide-y divide-[var(--soft-line)]">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3.5 px-4 py-3">
          <div className="h-11 w-11 rounded-[14px] skeleton-shimmer" style={{ ['--shimmer-delay' as any]: `${i * 0.12}s` }} />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-28 rounded-full skeleton-shimmer" />
            <div className="h-3 w-20 rounded-full skeleton-shimmer" />
          </div>
          <div className="space-y-2">
            <div className="ml-auto h-3.5 w-20 rounded-full skeleton-shimmer" />
            <div className="ml-auto h-3 w-14 rounded-full skeleton-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-8 py-12 text-center animate-soft-rise">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[20px] bg-[var(--info-tint)] text-[var(--info)] animate-soft-float">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[var(--ink)]">{title}</h3>
      {text && <p className="mt-1 max-w-[260px] text-sm text-[var(--ink-3)]">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Parcours en étapes (dépôt / retrait / crypto…)                      */
/* ------------------------------------------------------------------ */

export function FlowProgress({ step, total, label }: { step: number; total: number; label?: string }) {
  const pct = Math.max(0, Math.min(1, step / total)) * 100;
  return (
    <div className="px-5 pb-3">
      <div className="mb-1.5 flex items-center justify-between text-[12px] font-medium text-[var(--ink-3)]">
        <span>{label}</span>
        <span className="tabular-nums">Étape {Math.min(step, total)}/{total}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--soft-muted)]">
        <div
          className="h-full rounded-full bg-[#1f4fd8] transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/** Titre de section d'une étape. */
export function StepTitle({ title, hint }: { title: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="mb-4 px-1">
      <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[var(--ink)]">{title}</h2>
      {hint && <p className="mt-1 text-[14px] text-[var(--ink-2)]">{hint}</p>}
    </div>
  );
}

/** Logo arrondi (plateforme, réseau…). */
export function LogoBox({ src, alt = '', size = 44, fallback, className }: { src?: string | null; alt?: string; size?: number; fallback?: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-[var(--soft-line)] bg-white', className)}
      style={{ width: size, height: size }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="h-full w-full object-contain p-1" />
      ) : (
        fallback
      )}
    </div>
  );
}

/** Tuile de choix en grille (plateformes). */
export function ChoiceTile({ selected, onClick, image, label, index = 0 }: { selected?: boolean; onClick?: () => void; image?: string | null; label: string; index?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'soft-press relative flex flex-col items-center gap-3 rounded-[22px] border bg-[var(--soft-surface)] px-3 pb-4 pt-5 shadow-[var(--soft-shadow)] animate-soft-rise transition-colors',
        selected ? 'border-[#1f4fd8] ring-2 ring-[#1f4fd8]/15' : 'border-[var(--soft-line)]',
      )}
      style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}
    >
      <LogoBox src={image} alt={label} size={64} />
      <span className="line-clamp-1 text-[14px] font-semibold text-[var(--ink)]">{label}</span>
      {selected && (
        <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-[#1f4fd8] text-white animate-soft-pop">
          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3.5}><path d="M5 12l5 5L20 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      )}
    </button>
  );
}

/** Ligne de choix dans une carte (réseau, numéro, ID…). */
export function OptionRow({
  leading,
  title,
  subtitle,
  onClick,
  selected,
  trailing,
  index = 0,
}: {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClick?: () => void;
  selected?: boolean;
  trailing?: React.ReactNode;
  index?: number;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter') onClick?.(); }}
      className={cn(
        'flex w-full cursor-pointer items-center gap-3.5 px-4 py-3.5 text-left transition-colors active:bg-[var(--soft-muted)] animate-soft-rise',
        selected && 'bg-[var(--info-tint)]',
      )}
      style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}
    >
      {leading}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-[var(--ink)]">{title}</div>
        {subtitle && <div className="truncate text-[13px] text-[var(--ink-3)]">{subtitle}</div>}
      </div>
      {trailing ?? <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-3)]" />}
    </div>
  );
}

export function IconButton({ children, onClick, label, tone = 'neutral' }: { children: React.ReactNode; onClick?: (e: React.MouseEvent) => void; label: string; tone?: 'neutral' | 'bad' }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        'soft-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
        tone === 'bad' ? 'text-[var(--bad)] hover:bg-[var(--bad-tint)]' : 'text-[var(--ink-3)] hover:bg-[var(--soft-muted)]',
      )}
    >
      {children}
    </button>
  );
}

/** Bouton d'ajout en pointillés. */
export function AddButton({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="soft-press flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-[#1f4fd8]/35 bg-[var(--info-tint)] text-[15px] font-semibold text-[var(--info)]"
    >
      <span className="text-lg leading-none">+</span>
      {children}
    </button>
  );
}

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="mb-2 block px-1 text-[13px] font-medium text-[var(--ink-2)]">{children}</label>;
}

export const TextField = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  ({ className, invalid, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'h-[54px] w-full rounded-2xl border bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)]',
        invalid
          ? 'border-[var(--bad)] focus:ring-4 focus:ring-[var(--bad-tint)]'
          : 'border-[var(--soft-line)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10',
        className,
      )}
      {...props}
    />
  ),
);
TextField.displayName = 'TextField';

export function Notice({ tone = 'info', icon, children, className }: { tone?: 'info' | 'ok' | 'warn' | 'bad'; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  const map = {
    info: 'bg-[var(--info-tint)] text-[var(--info)]',
    ok: 'bg-[var(--ok-tint)] text-[var(--ok)]',
    warn: 'bg-[var(--warn-tint)] text-[var(--warn)]',
    bad: 'bg-[var(--bad-tint)] text-[var(--bad)]',
  } as const;
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed animate-soft-rise', map[tone], className)}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function SummaryRow({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span className="text-[13.5px] text-[var(--ink-3)]">{label}</span>
      <span className="min-w-0 truncate text-right text-[14.5px] font-semibold text-[var(--ink)]">{children}</span>
    </div>
  );
}

/** Feuille modale du bas. */
export function Sheet({ open, onClose, children, className }: { open: boolean; onClose?: () => void; children: React.ReactNode; className?: string }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40 animate-in fade-in duration-200" onClick={onClose} />
      <div
        className={cn(
          'relative mx-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-[var(--soft-surface)] px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-3 text-[var(--ink)] shadow-2xl animate-in slide-in-from-bottom-10 duration-300',
          className,
        )}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[var(--soft-line)]" />
        {children}
      </div>
    </div>
  );
}

/** Saisie de montant grand format + raccourcis. */
export function AmountField({
  value,
  onChange,
  name = 'amount',
  min,
  max,
  invalid,
  presets,
  onPreset,
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  name?: string;
  min?: number;
  max?: number;
  invalid?: boolean;
  presets?: number[];
  onPreset?: (v: number) => void;
}) {
  const ok = !!value && !invalid;
  return (
    <div>
      <div
        className={cn(
          'rounded-[22px] border bg-[var(--soft-surface)] px-5 pb-4 pt-5 text-center shadow-[var(--soft-shadow)] transition-colors',
          !value ? 'border-[var(--soft-line)]' : invalid ? 'border-[var(--bad)]' : 'border-[var(--ok)]',
        )}
      >
        <p className="text-[12.5px] font-medium text-[var(--ink-3)]">Montant</p>
        <div className="mt-1 flex items-baseline justify-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            name={name}
            value={value}
            onChange={onChange}
            placeholder="0"
            min={min}
            max={max}
            step="1"
            className="w-full min-w-0 bg-transparent text-center text-[40px] font-bold tracking-tight text-[var(--ink)] outline-none placeholder:text-[var(--soft-line)] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            style={{ maxWidth: `${Math.max(2, (value || '0').length + 1)}ch` }}
          />
          <span className="text-[18px] font-semibold text-[var(--ink-3)]">FCFA</span>
        </div>
        {min != null && max != null && (
          <p className={cn('mt-1 text-[12.5px] font-medium', !value ? 'text-[var(--ink-3)]' : ok ? 'text-[var(--ok)]' : 'text-[var(--bad)]')}>
            Entre {formatXof(min)} et {formatXof(max)}
          </p>
        )}
      </div>
      {presets && presets.length > 0 && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onPreset?.(p)}
              className={cn(
                'soft-press rounded-xl border py-2 text-[13px] font-semibold tabular-nums transition-colors',
                String(p) === value ? 'border-transparent bg-[#1f4fd8] text-white' : 'border-[var(--soft-line)] bg-[var(--soft-surface)] text-[var(--ink-2)]',
              )}
            >
              {p >= 1000 ? `${p / 1000}k` : p}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Choisit 4 montants rapides dans [min, max]. */
export function amountPresets(min: number, max: number): number[] {
  const base = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
  return base.filter((v) => v >= (min || 0) && (!max || v <= max)).slice(0, 4);
}
