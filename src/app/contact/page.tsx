'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/axios';
import { fetchSettings, uploadChatImage } from '@/lib/blaffa-api';
import { formatWhatsAppLink } from '@/lib/link-utils';
import { getCache, CACHE_KEYS } from '@/lib/cache';
import { BxSheet, Bt, MHd, Mx, Press, apiErrorText, spacedPhone } from '@/components/blaffa/ui';
import ChatSheet from '@/components/blaffa/ChatSheet';

const PREFILL_STORAGE_KEY = 'blaffa_chatbot_prefill';

type Settings = {
  use_chatbot?: boolean; use_whatsapp?: boolean; use_telegram?: boolean; telegram?: string; whatsapp_phone?: string; whatsapp_phone_indi?: string; support_phone?: string | null; support_email?: string | null;
};
type Profile = { first_name?: string; last_name?: string; email?: string; phone?: string };

function WriteSheet({ open, onClose, prefill }: { open: boolean; onClose: () => void; prefill: string }) {
  const [form, setForm] = useState({ fullname: '', email: '', phone: '', message: '' });
  const [image, setImage] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    const p = getCache<Profile>(CACHE_KEYS.USER_PROFILE);
    setSent(false);
    setError('');
    setForm((f) => ({
      fullname: f.fullname || [p?.first_name, p?.last_name].filter(Boolean).join(' '),
      email: f.email || p?.email || '',
      phone: f.phone || p?.phone || '',
      message: f.message || prefill,
    }));
  }, [open, prefill]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!localStorage.getItem('accessToken')) { window.location.href = '/login'; return; }
    setBusy(true);
    setError('');
    try {
      const images = image ? [await uploadChatImage(image)] : [];
      await api.post('/blaffa/reclamation', { ...form, image: images });
      setSent(true);
      setForm((f) => ({ ...f, message: '' }));
      setImage(null);
    } catch (err) {
      setError(apiErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BxSheet open={open} onClose={onClose}>
      <h3><span className="ic">✉</span>Écrire au support</h3>
      {sent ? (
        <>
          <div className="bx-note vert" style={{ margin: '16px 0' }}>✓ <b>Demande envoyée.</b> Nous vous répondons vite.</div>
          <Bt onClick={onClose}>J&apos;ai compris</Bt>
        </>
      ) : (
        <form className="bx-form" onSubmit={submit}>
          <label htmlFor="c-n">Nom et prénom</label><input id="c-n" className="t" required value={form.fullname} onChange={set('fullname')} />
          <label htmlFor="c-e">E-mail</label><input id="c-e" className="t" type="email" required value={form.email} onChange={set('email')} />
          <label htmlFor="c-p">Téléphone ou ID joueur</label><input id="c-p" className="t" value={form.phone} onChange={set('phone')} />
          <label htmlFor="c-m">Message</label><textarea id="c-m" rows={4} required placeholder="Référence de la transaction et votre problème…" value={form.message} onChange={set('message')} />
          <label className="up" style={{ marginTop: 12 }}>
            {image ? `✓ ${image.name}` : "📷 Ajouter une capture d'écran"}
            <input type="file" accept="image/*" hidden onChange={(e) => setImage(e.target.files?.[0] || null)} />
          </label>
          {error && <div className="bx-err" style={{ margin: '10px 0 0' }}>{error}</div>}
          <div className="bx-btns2"><Bt type="submit" loading={busy}>Envoyer</Bt></div>
        </form>
      )}
    </BxSheet>
  );
}

function ContactContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [chat, setChat] = useState(false);
  const [write, setWrite] = useState(false);
  const [prefill, setPrefill] = useState('');

  useEffect(() => {
    let stored = '';
    try {
      stored = sessionStorage.getItem(PREFILL_STORAGE_KEY) || '';
      sessionStorage.removeItem(PREFILL_STORAGE_KEY);
    } catch { /* ignore */ }
    if (stored) setPrefill(stored);
    const open = params.get('open');
    if (open === 'form') setWrite(true);
    fetchSettings()
      .then((s) => {
        setSettings(s as Settings);
        if (open === 'assistant') {
          if ((s as Settings)?.use_chatbot) setChat(true);
          else setWrite(true);
        }
      })
      .catch(() => setSettings({}));
  }, [params]);

  const whatsapp = settings?.whatsapp_phone && settings.use_whatsapp !== false ? formatWhatsAppLink(settings.whatsapp_phone_indi as string, settings.whatsapp_phone) : '';
  const tel = (settings?.support_phone || '').trim();

  return (
    <><Mx n="02" fit>
      <MHd title="Support" onBack={() => (window.history.length > 1 ? router.back() : router.push('/dashboard'))} />
      <div className="hero">
        <div className="ic">🎧</div>
        <h2>Comment pouvons-nous<br />vous aider ?</h2>
        <p>Choisissez le moyen qui vous arrange,<br />nous répondons vite.</p>
      </div>
      <div className="panel">
        {whatsapp && (
          <a className="row" href={whatsapp} target="_blank" rel="noopener noreferrer">
            <div className="lg wa">✆</div><div className="m"><div className="t">WhatsApp <span className="bg">LE PLUS RAPIDE</span></div><div className="s">Réponse en quelques minutes</div></div><span className="cv">›</span>
          </a>
        )}
        {settings?.use_chatbot && (
          <Press className="row" onClick={() => setChat(true)}>
            <div className="lg ia">🤖</div><div className="m"><div className="t">Assistant IA</div><div className="s">Réponse immédiate, 24h/24</div></div><span className="cv">›</span>
          </Press>
        )}
        {settings?.use_telegram && settings.telegram && (
          <a className="row" href={settings.telegram} target="_blank" rel="noopener noreferrer">
            <div className="lg " style={{ background: "linear-gradient(145deg,#3fb4ee,#1c8fd0)" }}>➤</div><div className="m"><div className="t">Telegram</div><div className="s">Écrivez-nous sur Telegram</div></div><span className="cv">›</span>
          </a>
        )}
        {tel && (
          <a className="row" href={`tel:${tel.replace(/\s/g, '')}`}>
            <div className="lg tl">📞</div><div className="m"><div className="t">Nous appeler</div><div className="s">{spacedPhone(tel)}</div></div><span className="cv">›</span>
          </a>
        )}
          <Press className="row" onClick={() => setWrite(true)}>
            <div className="lg ml">✉</div><div className="m"><div className="t">Écrire au support</div><div className="s">Envoyez-nous votre demande</div></div><span className="cv">›</span>
          </Press>
      </div>
      <div className="note"><span className="q">?</span><span>Pour un problème de <b>dépôt</b> ou de <b>retrait</b>, envoyez-nous la <b>référence</b> de la transaction — on la retrouve tout de suite.</span></div>
    </Mx>
      {write && <div className="bx" style={{ display: 'contents' }}><WriteSheet open onClose={() => setWrite(false)} prefill={prefill} /></div>}
      {chat && <ChatSheet onClose={() => setChat(false)} initialMessage={prefill} />}
    </>
  );
}

export default function ContactPage() {
  return <Suspense fallback={<div className="bx" />}><ContactContent /></Suspense>;
}
