'use client';

import { useState, useRef, useEffect } from 'react';
import { Eye, EyeOff, ChevronDown, Check, Search } from 'lucide-react';
import Link from 'next/link';
import api from '@/lib/axios';
import { parseRegisterError } from '@/lib/registerErrors';
import Image from 'next/image';

// const GOOGLE_WEB_CLIENT_ID = '753574948805-a9orslut92jefkocpfjpkut9uvp831o4.apps.googleusercontent.com';
const GOOGLE_WEB_CLIENT_ID = '827338495555-adln59679pmgnetf452dtkj7dqa1263k.apps.googleusercontent.com';

// Country data with flags and codes
const countries = [
    { name: 'Burkina Faso', code: '+226', flag: '🇧🇫' },
    { name: 'Bénin', code: '+229', flag: '🇧🇯' },
    { name: "Côte d'Ivoire", code: '+225', flag: '🇨🇮' },
    { name: 'Sénégal', code: '+221', flag: '🇸🇳' },
    { name: 'Togo', code: '+228', flag: '🇹🇬' },
    { name: 'Mali', code: '+223', flag: '🇲🇱' },
    { name: 'Niger', code: '+227', flag: '🇳🇪' },
    { name: 'Ghana', code: '+233', flag: '🇬🇭' },
    { name: 'Nigeria', code: '+234', flag: '🇳🇬' },
];

export default function RegisterForm() {
    const [step, setStep] = useState(1);
    const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isGoogleLoading, setIsGoogleLoading] = useState(false);

    const handleGoogleRegister = () => {
        setIsGoogleLoading(true);
        const params = new URLSearchParams({
            client_id: GOOGLE_WEB_CLIENT_ID,
            redirect_uri: `${window.location.origin}/auth/google/callback`,
            response_type: 'token id_token',
            scope: 'openid email profile',
            nonce: Math.random().toString(36).substring(2),
        });
        window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    };

    // Form State
    const [lastName, setLastName] = useState('');
    const [firstName, setFirstName] = useState('');
    const [email, setEmail] = useState('');

    // Country code dropdown state
    const [countryCode, setCountryCode] = useState('+226');
    const [selectedCountry, setSelectedCountry] = useState(countries[0]);
    const [isCountryDropdownOpen, setIsCountryDropdownOpen] = useState(false);
    const [countrySearch, setCountrySearch] = useState('');
    const dropdownRef = useRef<HTMLDivElement>(null);
    const [phone, setPhone] = useState('');
    const [useWhatsapp, setUseWhatsapp] = useState(false);
    const [showWhatsappDialog, setShowWhatsappDialog] = useState(false);

    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [termsAccepted, setTermsAccepted] = useState(false);

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const response = await api.get('/blaffa/v2/setting/');
                const settings = Array.isArray(response.data) ? response.data[0] : response.data;
                setUseWhatsapp(Boolean(settings?.use_whatsapp));
            } catch {
                setUseWhatsapp(false);
            }
        };
        fetchSettings();
    }, []);

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsCountryDropdownOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleCountrySelect = (country: typeof countries[0]) => {
        setSelectedCountry(country);
        setCountryCode(country.code);
        setIsCountryDropdownOpen(false);
        setCountrySearch('');
    };

    const filteredCountries = countries.filter(country =>
        country.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
        country.code.includes(countrySearch)
    );

    const handleNext = (e: React.FormEvent) => {
        e.preventDefault();
        setNotification(null);

        if (step === 1) {
            if (!lastName || !firstName || !email) {
                setNotification({ type: 'error', message: 'Veuillez remplir tous les champs.' });
                return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                setNotification({ type: 'error', message: 'Adresse email invalide.' });
                return;
            }
            setStep(2);
        } else if (step === 2) {
            if (!phone) {
                setNotification({
                    type: 'error',
                    message: useWhatsapp
                        ? 'Veuillez entrer votre numéro WhatsApp.'
                        : 'Veuillez entrer votre numéro de téléphone.',
                });
                return;
            }
            setStep(3);
        } else if (step === 3) {
            handleSubmit();
        }
    };

    const handleBack = () => {
        if (step > 1) setStep(step - 1);
    };

    const registerUser = async (whatsappVerified: boolean) => {
        const fullPhone = `${countryCode.replace(/\D/g, '')}${phone.replace(/\s+/g, '')}`;
        const payload: Record<string, string | boolean> = {
            first_name: firstName,
            last_name: lastName,
            email,
            phone: phone.replace(/\s+/g, ''),
            phone_indicative: countryCode,
            password,
            re_password: confirmPassword,
        };
        if (useWhatsapp) {
            payload.user_whatsapp_phone = fullPhone;
            payload.whatsapp_verified = whatsappVerified;
        }

        await api.post('/auth/registration', payload);
        setShowWhatsappDialog(false);
        setNotification({ type: 'success', message: 'Inscription réussie! Veuillez vous connecter.' });
        setTimeout(() => {
            window.location.href = '/login';
        }, 1000);
    };

    const handleSubmit = async (skipWhatsappCheck = false) => {
        if (!termsAccepted) {
            setNotification({ type: 'error', message: 'Veuillez accepter les conditions d\'utilisation.' });
            return;
        }
        if (password !== confirmPassword) {
            setNotification({ type: 'error', message: 'Les mots de passe ne correspondent pas.' });
            return;
        }
        if (password.length < 6) {
            setNotification({ type: 'error', message: 'Le mot de passe doit contenir au moins 6 caractères.' });
            return;
        }

        setIsLoading(true);
        setNotification(null);
        if (skipWhatsappCheck) {
            setShowWhatsappDialog(false);
        }

        try {
            const fullPhone = `${countryCode.replace(/\D/g, '')}${phone.replace(/\s+/g, '')}`;
            let whatsappVerified = false;

            if (useWhatsapp && !skipWhatsappCheck) {
                try {
                    const checkResponse = await api.post('/auth/check-whatsapp-phone', {
                        user_whatsapp_phone: fullPhone,
                    });
                    if (checkResponse.data?.success) {
                        whatsappVerified = true;
                    } else {
                        setShowWhatsappDialog(true);
                        return;
                    }
                } catch (error: any) {
                    const message = error?.response?.data?.message;
                    if (message === 'NUMBER_NOT_ON_WHATSAPP' || message === 'INVALID_PHONE') {
                        setShowWhatsappDialog(true);
                        return;
                    }
                    if (message !== 'WHATSAPP_DISABLED') {
                        setNotification({
                            type: 'error',
                            message: 'Impossible de vérifier ce numéro WhatsApp. Réessayez.',
                        });
                        return;
                    }
                }
            }

            await registerUser(whatsappVerified);
        } catch (error: any) {
            console.error('Registration error:', error);
            setNotification({ type: 'error', message: parseRegisterError(error) });
        } finally {
            setIsLoading(false);
        }
    };

    const handleRegisterWithoutWhatsapp = () => {
        void handleSubmit(true);
    };

    return (
        <div className="w-full text-[var(--ink)]">
            {/* Progress Bar */}
            <div className="mb-7 flex items-center justify-between gap-1.5">
                {[1, 2, 3].map((s) => (
                    <div key={s} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--soft-muted)]">
                        <div
                            className={`absolute inset-y-0 left-0 rounded-full bg-[#1f4fd8] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${s <= step ? 'w-full' : 'w-0'}`}
                        />
                    </div>
                ))}
            </div>

            {/* Header */}
            <div className="flex justify-between items-center mb-6">
                <div>
                    <h1 className="text-[26px] font-bold tracking-tight">Créez votre compte</h1>
                    <p className="mt-0.5 text-[14px] text-[var(--ink-2)]">Étape {step} sur 3</p>
                </div>
                {step > 1 && (
                    <button
                        type="button"
                        onClick={handleBack}
                        className="soft-press rounded-full bg-[var(--soft-muted)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--ink-2)]"
                    >
                        Retour
                    </button>
                )}
            </div>

            {notification && (
                <div className={`mb-4 rounded-2xl px-4 py-3 text-[14px] font-medium animate-soft-rise ${notification.type === "success" ? "bg-[var(--ok-tint)] text-[var(--ok)]" : "bg-[var(--bad-tint)] text-[var(--bad)]"}`}>
                    {notification.message}
                </div>
            )}

            {showWhatsappDialog && (
                <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 animate-in fade-in duration-200">
                    <div className="w-full max-w-lg rounded-t-[28px] bg-[var(--soft-surface)] p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] shadow-2xl animate-in slide-in-from-bottom-10 duration-300">
                        <h2 className="text-lg font-semibold text-[var(--ink)]">Numéro WhatsApp introuvable</h2>
                        <p className="mt-2 text-[14px] text-[var(--ink-2)]">
                            Ce numéro n&apos;a pas été trouvé sur WhatsApp. Vous pourrez le configurer plus tard dans votre profil.
                        </p>
                        <div className="mt-6 flex flex-col gap-3">
                            <button
                                type="button"
                                onClick={handleRegisterWithoutWhatsapp}
                                disabled={isLoading}
                                className="soft-press h-[52px] w-full rounded-2xl bg-[#1f4fd8] text-[15px] font-semibold text-white disabled:opacity-60"
                            >
                                {isLoading ? 'Inscription...' : 'Continuer'}
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowWhatsappDialog(false)}
                                disabled={isLoading}
                                className="soft-press h-[52px] w-full rounded-2xl border border-[var(--soft-line)] text-[15px] font-semibold text-[var(--ink)] disabled:opacity-60"
                            >
                                Modifier le numéro
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <form onSubmit={handleNext} className="space-y-5">

                {/* STEP 1: Personal Info */}
                {step === 1 && (
                    <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300">
                        <div>
                            <label className="mb-2 block px-1 text-[13px] font-medium text-[var(--ink-2)]">Nom</label>
                            <input
                                type="text"
                                value={lastName}
                                onChange={(e) => setLastName(e.target.value)}
                                placeholder="ex: JOHN"
                                className="h-[54px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                                required
                            />
                        </div>
                        <div>
                            <label className="mb-2 block px-1 text-[13px] font-medium text-[var(--ink-2)]">Prénom</label>
                            <input
                                type="text"
                                value={firstName}
                                onChange={(e) => setFirstName(e.target.value)}
                                placeholder="ex: Doe"
                                className="h-[54px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                                required
                            />
                        </div>
                        <div>
                            <label className="mb-2 block px-1 text-[13px] font-medium text-[var(--ink-2)]">Email</label>
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="ex: johndoe@gmail.com"
                                className="h-[54px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                                required
                            />
                        </div>
                    </div>
                )}

                {/* STEP 2: Phone */}
                {step === 2 && (
                    <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300">
                        <div>
                            <label className="mb-2 block px-1 text-[13px] font-medium text-[var(--ink-2)]">
                                {useWhatsapp ? 'Numéro WhatsApp' : 'Téléphone'}
                            </label>
                            <div className="relative flex h-[54px] overflow-visible rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] transition focus-within:border-[#1f4fd8] focus-within:ring-4 focus-within:ring-[#1f4fd8]/10">
                                {/* Country Code Selector (Interactive Dropdown) */}
                                <div className="relative" ref={dropdownRef}>
                                    <button
                                        type="button"
                                        onClick={() => setIsCountryDropdownOpen(!isCountryDropdownOpen)}
                                        className="flex h-full cursor-pointer items-center rounded-l-2xl border-r border-[var(--soft-line)] bg-[var(--soft-muted)] px-3"
                                    >
                                        <span className="text-2xl mr-2">{selectedCountry.flag}</span>
                                        <span className="mr-1 font-medium text-[var(--ink)]">{selectedCountry.code}</span>
                                        <ChevronDown size={16} className={`text-[var(--ink-3)] transition-transform duration-300 ${isCountryDropdownOpen ? 'rotate-180' : ''}`} />
                                    </button>

                                    {/* Dropdown Menu */}
                                    {isCountryDropdownOpen && (
                                        <div className="absolute left-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] shadow-[var(--soft-shadow-lift)] animate-in fade-in slide-in-from-top-2 duration-200">
                                            {/* Search Input */}
                                            <div className="border-b border-[var(--soft-line)] p-3">
                                                <div className="relative">
                                                    <input
                                                        type="text"
                                                        value={countrySearch}
                                                        onChange={(e) => setCountrySearch(e.target.value)}
                                                        placeholder="Search country"
                                                        className="w-full rounded-xl border border-[var(--soft-line)] bg-[var(--soft-muted)] py-2.5 pl-4 pr-10 text-sm text-[var(--ink)] outline-none focus:border-[#1f4fd8]"
                                                    />
                                                    <Search size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-3)]" />
                                                </div>
                                            </div>

                                            {/* Country List */}
                                            <div className="max-h-64 overflow-y-auto">
                                                {filteredCountries.length > 0 ? (
                                                    filteredCountries.map((country) => (
                                                        <button
                                                            key={country.code}
                                                            type="button"
                                                            onClick={() => handleCountrySelect(country)}
                                                            className="flex w-full items-center justify-between border-b border-[var(--soft-line)] px-5 py-3 transition-colors last:border-b-0 hover:bg-[var(--soft-muted)]"
                                                        >
                                                            <div className="flex items-center gap-3">
                                                                <span className="text-2xl">{country.flag}</span>
                                                                <span className="text-sm font-medium text-[var(--ink)]">{country.name}</span>
                                                            </div>
                                                            <span className="text-sm font-semibold text-[var(--ink-2)]">{country.code}</span>
                                                        </button>
                                                    ))
                                                ) : (
                                                    <div className="px-6 py-8 text-center text-sm text-[var(--ink-3)]">
                                                        No countries found
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <input
                                    type="tel"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="flex-1 bg-transparent px-4 text-[16px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-3)]"
                                    placeholder="00 00 00 00"
                                    required
                                    autoFocus
                                />
                            </div>
                            <div className="text-right mt-1">
                                <span className="text-xs text-[var(--ink-3)]">{phone.length}/8</span>
                            </div>
                            {useWhatsapp && (
                                <p className="mt-2 px-1 text-[13px] text-[var(--ink-2)]">
                                    Ce numéro sera enregistré sur votre compte et vérifié sur WhatsApp lors de l&apos;inscription.
                                </p>
                            )}
                        </div>
                    </div>
                )}

                {/* STEP 3: Password & Terms */}
                {step === 3 && (
                    <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300">
                        <div>
                            <label className="mb-2 block px-1 text-[13px] font-medium text-[var(--ink-2)]">Mot de passe</label>
                            <div className="relative">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="ex: Tim00225@"
                                    className="h-[54px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-[var(--ink-3)]"
                                >
                                    {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label className="mb-2 block px-1 text-[13px] font-medium text-[var(--ink-2)]">Confirmer le mot de passe</label>
                            <div className="relative">
                                <input
                                    type={showConfirmPassword ? "text" : "password"}
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="ex: Tim00225@"
                                    className="h-[54px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-[var(--ink-3)]"
                                >
                                    {showConfirmPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-start pt-2">
                            <div className="flex items-center h-5">
                                <input
                                    id="terms"
                                    type="checkbox"
                                    checked={termsAccepted}
                                    onChange={(e) => setTermsAccepted(e.target.checked)}
                                    className="h-5 w-5 rounded-md accent-[#1f4fd8]"
                                />
                            </div>
                            <div className="ml-3 text-sm">
                                <label htmlFor="terms" className="text-[var(--ink-2)]">
                                    En cliquant sur Suivant, vous acceptez nos <a href="/privacy-policy" className="font-semibold text-[#1f4fd8]">conditions d'utilisation</a> et confirmez que vous avez plus de 18 ans.
                                </label>
                            </div>
                        </div>
                    </div>
                )}

                {/* Submit / Next Button */}
                <button
                    type="submit"
                    disabled={isLoading}
                    className="soft-press mt-2 h-[52px] w-full rounded-2xl bg-[#1f4fd8] text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(31,79,216,0.55)] hover:bg-[#24407e] disabled:opacity-60"
                >
                    {isLoading ? 'Traitement...' : step === 3 ? "S'inscrire" : 'Suivant'}
                </button>

                <div className="pt-2 text-center">
                    <p className="text-[14px] text-[var(--ink-2)]">
                        Vous avez un compte?{' '}
                        <Link href="/login" className="font-semibold text-[var(--info)]">
                            Se connecter
                        </Link>
                    </p>
                </div>

                {/* Google Register */}
                <div className="relative my-2 flex items-center">
                    <div className="flex-grow border-t border-[var(--soft-line)]"></div>
                    <span className="mx-3 text-[12px] font-medium text-[var(--ink-3)]">ou</span>
                    <div className="flex-grow border-t border-[var(--soft-line)]"></div>
                </div>
                <button
                    type="button"
                    onClick={handleGoogleRegister}
                    disabled={isGoogleLoading}
                    className="soft-press flex h-[52px] w-full items-center justify-center gap-3 rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] font-semibold text-[var(--ink)] shadow-[var(--soft-shadow)] disabled:opacity-70"
                >
                    {isGoogleLoading ? (
                        <span className="text-sm">Redirection...</span>
                    ) : (
                        <>
                            <svg className="w-5 h-5" viewBox="0 0 24 24">
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                            </svg>
                            <span className="text-sm">S'inscrire avec Google</span>
                        </>
                    )}
                </button>
            </form>
        </div>
    );
}
