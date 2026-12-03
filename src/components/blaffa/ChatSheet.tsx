'use client';

import { SupportChatbot } from '@/components/SupportChatbot';

export default function ChatSheet({ onClose, subtitle = 'En ligne', ...props }: {
  onClose: () => void; subtitle?: string; pageKey?: string; route?: string; screenTitle?: string; initialMessage?: string;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end bg-black/40 animate-in fade-in duration-200">
      <div className="mx-auto mt-auto flex h-[min(78vh,640px)] max-h-[calc(100dvh-env(safe-area-inset-top)-4.5rem)] w-full max-w-lg flex-col rounded-t-[28px] bg-[var(--soft-surface)] pb-[calc(env(safe-area-inset-bottom)+0.5rem)] shadow-2xl animate-in slide-in-from-bottom-10 duration-300">
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[var(--soft-line)]" />
        <div className="flex shrink-0 items-center gap-3 px-4 pb-2 pt-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eaeffd] text-[20px]">🤖</span>
          <div className="flex-1">
            <p className="text-[16px] font-semibold text-[var(--ink)]">Assistant IA</p>
            <p className="text-[12.5px] text-[var(--ok)]">{subtitle}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--soft-muted)] text-[var(--ink-2)]">✕</button>
        </div>
        <div className="min-h-0 flex-1 px-3 pb-2"><SupportChatbot hideHeader {...props} /></div>
      </div>
    </div>
  );
}
