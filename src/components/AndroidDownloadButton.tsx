'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

/** Bouton « Télécharger l'application » : site web uniquement, masqué si l'app est installée. */
export default function AndroidDownloadButton({ downloadLink }: { downloadLink: string }) {
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean }; navigator: Navigator & { standalone?: boolean } };
    const installed = window.matchMedia('(display-mode: standalone)').matches || w.navigator.standalone || w.Capacitor?.isNativePlatform?.();
    setVisible(!installed);
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  if (!visible) return null;
  return (
    <div className="bx-dlw" ref={ref}>
      <button type="button" className="bx-dl bx-press" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="rob">🤖</span>TÉLÉCHARGER L&apos;APPLICATION MOBILE <span className="ch">▾</span>
      </button>
      {open && (
        <div className="bx-dlm">
          <Link href={`/download-android?link=${encodeURIComponent(downloadLink)}`}>Application Android</Link>
          <Link href="/download-ios">Application iPhone</Link>
        </div>
      )}
    </div>
  );
}
