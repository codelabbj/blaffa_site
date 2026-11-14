"use client"
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { X, Camera, Bot, Mail, Headset, Send } from 'lucide-react';
import { Card, FieldLabel, IconTile, OptionRow, PageHeader, PrimaryButton, Screen, Sheet, TextField } from '@/components/ui/kit';
import { useTheme } from '../../components/ThemeProvider';
import { fetchSettings } from '@/lib/blaffa-api';
import { SupportChatbot } from '@/components/SupportChatbot';

const PREFILL_STORAGE_KEY = 'blaffa_chatbot_prefill';

function ContactPageContent() {
    const { theme } = useTheme();
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [chatbotEnabled, setChatbotEnabled] = useState(false);
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [settingsLoaded, setSettingsLoaded] = useState(false);
    const [prefillMessage, setPrefillMessage] = useState('');

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const settings = await fetchSettings();
                if (!cancelled) {
                    setChatbotEnabled(Boolean(settings?.use_chatbot));
                }
            } catch {
                if (!cancelled) setChatbotEnabled(false);
            } finally {
                if (!cancelled) setSettingsLoaded(true);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        try {
            const stored = sessionStorage.getItem(PREFILL_STORAGE_KEY);
            if (stored) {
                setPrefillMessage(stored);
                sessionStorage.removeItem(PREFILL_STORAGE_KEY);
            }
        } catch {
            /* ignore */
        }
    }, []);

    useEffect(() => {
        if (!settingsLoaded) return;
        const openAssistant = searchParams.get('open') === 'assistant';
        if (openAssistant && chatbotEnabled) {
            setIsChatOpen(true);
        }
    }, [settingsLoaded, chatbotEnabled, searchParams]);

    const area = 'w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 py-3.5 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4e9c] focus:ring-4 focus:ring-[#1f4e9c]/10 resize-none';

    return (
        <Screen>
            <PageHeader title="Support" />

            <main className="space-y-5 px-5 pb-28 pt-3 stagger">
                <div className="text-center">
                    <IconTile tone="info" size={64} className="mx-auto rounded-[22px] animate-soft-float"><Headset className="h-8 w-8" /></IconTile>
                    <h1 className="mt-4 text-[24px] font-bold tracking-tight">Comment pouvons-nous vous aider&nbsp;?</h1>
                    <p className="mx-auto mt-1.5 max-w-[300px] text-[15px] text-[var(--ink-2)]">
                        Trouvez une réponse rapide ou écrivez-nous, nous répondons vite.
                    </p>
                </div>

                <Card className="overflow-hidden divide-y divide-[var(--soft-line)]">
                    {settingsLoaded && chatbotEnabled && (
                        <OptionRow
                            leading={<IconTile tone="info" size={46}><Bot className="h-6 w-6" /></IconTile>}
                            title="Assistant IA"
                            subtitle="Réponse immédiate, 24h/24"
                            onClick={() => setIsChatOpen(true)}
                        />
                    )}
                    <OptionRow
                        leading={<IconTile tone="ok" size={46}><Mail className="h-6 w-6" /></IconTile>}
                        title="Écrire au support"
                        subtitle="Envoyez-nous votre demande"
                        onClick={() => setIsFormOpen(true)}
                    />
                </Card>
            </main>

            {/* Assistant */}
            {isChatOpen && chatbotEnabled && (
                <div className="fixed inset-0 z-[60] flex flex-col justify-end bg-black/40 animate-in fade-in duration-200">
                    <div className="mx-auto mt-auto flex h-[min(78vh,640px)] max-h-[calc(100dvh-env(safe-area-inset-top)-4.5rem)] w-full max-w-lg flex-col rounded-t-[28px] bg-[var(--soft-surface)] pb-[calc(env(safe-area-inset-bottom)+0.5rem)] shadow-2xl animate-in slide-in-from-bottom-10 duration-300">
                        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[var(--soft-line)]" />
                        <div className="flex shrink-0 items-center gap-3 px-4 pb-2 pt-3">
                            <IconTile tone="info" size={40}><Bot className="h-5 w-5" /></IconTile>
                            <div className="flex-1">
                                <p className="text-[16px] font-semibold text-[var(--ink)]">Assistant IA</p>
                                <p className="flex items-center gap-1.5 text-[12.5px] text-[var(--ok)]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" /> En ligne
                                </p>
                            </div>
                            <button
                                onClick={() => setIsChatOpen(false)}
                                aria-label="Fermer"
                                className="soft-press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--soft-muted)] text-[var(--ink-2)]"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <div className="min-h-0 flex-1 px-3 pb-2">
                            <SupportChatbot hideHeader initialMessage={prefillMessage} />
                        </div>
                    </div>
                </div>
            )}

            {/* Formulaire */}
            <Sheet open={isFormOpen} onClose={() => setIsFormOpen(false)}>
                <h2 className="text-[22px] font-semibold tracking-tight">Écrivez-nous</h2>
                <p className="mt-1 text-[14px] text-[var(--ink-2)]">Nous aimons avoir de vos nouvelles.</p>
                <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); setIsFormOpen(false); }}>
                    <div><FieldLabel>Nom et prénom</FieldLabel><TextField type="text" /></div>
                    <div><FieldLabel>E-mail</FieldLabel><TextField type="email" /></div>
                    <div><FieldLabel>Téléphone ou ID joueur</FieldLabel><TextField type="text" /></div>
                    <div>
                        <FieldLabel>Message</FieldLabel>
                        <textarea rows={4} placeholder="Bonjour, j'ai besoin d'aide concernant…" className={area} />
                    </div>
                    <div>
                        <FieldLabel>Capture d&apos;écran du paiement</FieldLabel>
                        <div className="flex h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-[var(--soft-line)] bg-[var(--soft-muted)] text-[var(--ink-3)]">
                            <Camera className="h-7 w-7" strokeWidth={1.5} />
                            <span className="text-[13px] font-medium">Ajouter une image</span>
                        </div>
                    </div>
                    <PrimaryButton type="submit" icon={<Send className="h-4 w-4" />}>Envoyer</PrimaryButton>
                </form>
            </Sheet>
        </Screen>
    );
}

export default function ContactPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[var(--soft-bg)]" />
        }>
            <ContactPageContent />
        </Suspense>
    );
}
