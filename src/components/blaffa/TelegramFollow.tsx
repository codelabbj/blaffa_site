'use client';

export const BLAFFA_TELEGRAM_URL = 'https://t.me/blaffanet';

/** Lien « Suivez-nous sur Telegram » (profil, détail de transaction). */
export default function TelegramFollow({ className = '' }: { className?: string }) {
  return (
    <a
      href={BLAFFA_TELEGRAM_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`soft-press flex items-center gap-3 rounded-2xl border border-[#cfe6f7] bg-[#eef7fd] p-4 text-left no-underline ${className}`}
    >
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
        style={{ background: 'linear-gradient(145deg,#3fb4ee,#1c8fd0)' }}
        aria-hidden
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
          <path d="M21.94 4.66a1.1 1.1 0 0 0-1.5-1.2L2.9 10.2c-1.03.4-1.02 1.86.02 2.24l4.3 1.56 1.66 5.2c.24.75 1.2.97 1.75.4l2.4-2.46 4.42 3.25c.7.52 1.7.13 1.88-.72l2.6-13.01ZM9.6 14.1l7.7-6.8-6.07 7.94-.3 2.9-1.33-4.04Z" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-bold text-[#0f1b3d]">Suivez-nous sur Telegram</span>
        <span className="block truncate text-[12.5px] text-[#5b6785]">t.me/blaffanet</span>
      </span>
      <span className="text-[18px] text-[#1c8fd0]" aria-hidden>›</span>
    </a>
  );
}

/** Même format que les boutons .bt des écrans de détail (.btns). */
export function TelegramButton() {
  return (
    <a href={BLAFFA_TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="bt tg">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden>
        <path d="M21.94 4.66a1.1 1.1 0 0 0-1.5-1.2L2.9 10.2c-1.03.4-1.02 1.86.02 2.24l4.3 1.56 1.66 5.2c.24.75 1.2.97 1.75.4l2.4-2.46 4.42 3.25c.7.52 1.7.13 1.88-.72l2.6-13.01ZM9.6 14.1l7.7-6.8-6.07 7.94-.3 2.9-1.33-4.04Z" />
      </svg>
      Suivez-nous sur Telegram
    </a>
  );
}
