'use client';

import React from 'react';
import { WifiOff, RefreshCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/components/ThemeProvider';

interface ConnectionErrorProps {
  onRetry: () => void;
  message?: string;
}

const ConnectionError: React.FC<ConnectionErrorProps> = ({ onRetry, message }) => {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-[20px] bg-[var(--bad-tint)] text-[var(--bad)] animate-soft-float">
        <WifiOff size={28} />
      </div>
      
      <h3 className="mb-1.5 text-[18px] font-semibold text-[var(--ink)]">
        {t('Problème de connexion')}
      </h3>
      
      <p className="mb-6 max-w-xs text-[14px] leading-relaxed text-[var(--ink-2)]">
        {message || t("Pas de connexion ou connexion internet lente. Veuillez vérifier votre connexion et réessayer.")}
      </p>
      
      <button
        onClick={onRetry}
        className="soft-press flex h-11 items-center gap-2 rounded-full bg-[#1f4fd8] px-6 text-[14px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(31,79,216,0.55)]"
      >
        <RefreshCcw size={16} />
        {t('Réessayer')}
      </button>
    </div>
  );
};

export default ConnectionError;
