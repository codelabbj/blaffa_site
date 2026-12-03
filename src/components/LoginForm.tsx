'use client';

import { useState, useEffect, useRef } from 'react';
// import { useTranslation } from 'react-i18next'; // Keeping translation optional for now based on image strictness
import { Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useTheme } from './ThemeProvider';
import api from '@/lib/axios';

const GOOGLE_WEB_CLIENT_ID = '827338495555-adln59679pmgnetf452dtkj7dqa1263k.apps.googleusercontent.com';

export default function LoginForm() {
    // const { t } = useTranslation();
    const { theme } = useTheme();

    // Login states
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const [isGoogleLoading, setIsGoogleLoading] = useState(false);

    // Forgot password states
    const [isForgotPassword, setIsForgotPassword] = useState(false);
    const [forgotPasswordStep, setForgotPasswordStep] = useState(1); // 1: Email, 2: OTP, 3: New Password, 4: Success
    const [forgotEmail, setForgotEmail] = useState('');
    const [otp, setOtp] = useState(['', '', '', '']); // 4 digit OTP
    const [newPassword, setNewPassword] = useState('');
    const [confirmNewPassword, setConfirmNewPassword] = useState('');
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [resendTimer, setResendTimer] = useState(0);

    // OTP input refs
    const otpRefs = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];

    // Persistence Key
    const CREDS_KEY = 'blaffa_remembered_creds';

    // Load saved credentials on mount
    useEffect(() => {
        const savedCreds = localStorage.getItem(CREDS_KEY);
        if (savedCreds) {
            try {
                const { email: savedEmail, password: savedPassword } = JSON.parse(savedCreds);
                setEmail(savedEmail || '');
                setPassword(savedPassword || '');
                setRememberMe(true);
            } catch (e) {
                console.error('Error parsing saved credentials', e);
            }
        }
    }, []);

    // Resend timer countdown
    useEffect(() => {
        if (resendTimer > 0) {
            const timer = setTimeout(() => setResendTimer(resendTimer - 1), 1000);
            return () => clearTimeout(timer);
        }
    }, [resendTimer]);

  const handleGoogleLogin = () => {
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

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setNotification(null);

        // Basic validation
        if (!email || !password) {
            setNotification({ type: 'error', message: 'Veuillez remplir tous les champs.' });
            setIsLoading(false);
            return;
        }

        try {
            const payload = {
                email_or_phone: email.replace(/\s+/g, ''),
                password
            };

            const response = await api.post('/auth/login', payload);

            console.log('Login response:', response.data);
            const { refresh, access, data } = response.data;

            localStorage.setItem('refreshToken', refresh);
            localStorage.setItem('accessToken', access);
            if (data && data.id) {
                localStorage.setItem('userId', data.id.toString());
            }
            // Save email for profile password update helper
            localStorage.setItem('userEmail', email.replace(/\s+/g, ''));

            // Store credentials for auto-fill on next login
            localStorage.setItem(CREDS_KEY, JSON.stringify({ email: email.replace(/\s+/g, ''), password }));

            api.defaults.headers.common['Authorization'] = `Bearer ${access}`;

            // Initialize Push Notifications
            try {
                const { initializePushNotifications } = await import('@/lib/push-notifications');
                await initializePushNotifications();
            } catch (pushError) {
                console.error('Push Notification Initialization Error:', pushError);
            }

            setNotification({ type: 'success', message: 'Connexion réussie! Redirection...' });

            try {
                const { bootstrapAfterLogin } = await import('@/lib/session-bootstrap');
                await bootstrapAfterLogin();
            } catch (bootstrapError) {
                console.error('Session bootstrap error:', bootstrapError);
            }

            window.location.href = '/dashboard';

        } catch (error: any) {
            console.error('Login error:', error);
            let message = 'Une erreur est survenue.';

            if (error.response?.data?.message) {
                message = error.response.data.message;
            } else if (error.response?.status === 401) {
                message = 'Identifiants incorrects.';
            }

            setNotification({ type: 'error', message });
        } finally {
            setIsLoading(false);
        }
    };

    const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setNotification(null);

        try {
            if (forgotPasswordStep === 1) {
                // Step 1: Send OTP
                await api.post('/auth/send_otp', { email: forgotEmail });
                setNotification({ type: 'success', message: 'OTP envoyé à votre email.' });
                setForgotPasswordStep(2);
                setResendTimer(116); // Start 116 second countdown
            } else if (forgotPasswordStep === 2) {
                // Step 2: Verify OTP and move to password reset
                const otpCode = otp.join('');
                if (otpCode.length !== 4) {
                    setNotification({ type: 'error', message: 'Veuillez entrer le code complet.' });
                    setIsLoading(false);
                    return;
                }
                setForgotPasswordStep(3);
            } else if (forgotPasswordStep === 3) {
                // Step 3: Reset password
                if (newPassword !== confirmNewPassword) {
                    setNotification({ type: 'error', message: 'Les mots de passe ne correspondent pas.' });
                    setIsLoading(false);
                    return;
                }

                const otpCode = otp.join('');
                await api.post('/auth/reset_password', {
                    otp: otpCode,
                    new_password: newPassword,
                    confirm_new_password: confirmNewPassword
                });

                // Update remembered credentials if the email matches
                const savedCreds = localStorage.getItem(CREDS_KEY);
                if (savedCreds) {
                    try {
                        const creds = JSON.parse(savedCreds);
                        if (creds.email === forgotEmail) {
                            localStorage.setItem(CREDS_KEY, JSON.stringify({ ...creds, password: newPassword }));
                        }
                    } catch (e) { }
                }

                setForgotPasswordStep(4);
                // Auto redirect after 3 seconds
                setTimeout(() => {
                    handleBackToLogin(true);
                }, 3000);
            }
        } catch (error: any) {
            console.error('Forgot password error:', error);
            let message = 'Une erreur est survenue.';

            if (error.response?.data?.message) {
                message = error.response.data.message;
            }

            setNotification({ type: 'error', message });
        } finally {
            setIsLoading(false);
        }
    };

    const handleOtpChange = (index: number, value: string) => {
        if (!/^\d*$/.test(value)) return; // Only allow digits

        const newOtp = [...otp];
        newOtp[index] = value.slice(-1); // Only take last character
        setOtp(newOtp);

        // Auto-focus next input
        if (value && index < 3) {
            otpRefs[index + 1].current?.focus();
        }
    };

    const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Backspace' && !otp[index] && index > 0) {
            otpRefs[index - 1].current?.focus();
        }
    };

    const handleResendOtp = async () => {
        if (resendTimer > 0) return;

        try {
            await api.post('/auth/send_otp', { email: forgotEmail });
            setNotification({ type: 'success', message: 'OTP renvoyé à votre email.' });
            setResendTimer(116);
        } catch (error: any) {
            setNotification({ type: 'error', message: 'Erreur lors de l\'envoi de l\'OTP.' });
        }
    };

    const handleBackToLogin = (forceReload = false) => {
        setIsForgotPassword(false);
        setForgotPasswordStep(1);
        setForgotEmail('');
        setOtp(['', '', '', '']);
        setNewPassword('');
        setConfirmNewPassword('');
        setNotification(null);

        if (forceReload) {
            window.location.reload();
        }
    };

    // Render forgot password flow
    if (isForgotPassword) {
        return (
            <div className="w-full max-w-md mx-auto text-[var(--ink)]">
                <div className="mb-7">
                    <h1 className="text-[26px] font-bold tracking-tight mb-1">Réinitialiser le mot de passe</h1>
                    <p className="text-[14px] text-[var(--ink-2)]">Suivez les étapes pour récupérer votre compte</p>
                </div>

                {/* Notification */}
                {notification && (
                    <div className={`mb-5 rounded-2xl px-4 py-3 text-[14px] font-medium animate-soft-rise ${notification.type === "success" ? "bg-[var(--ok-tint)] text-[var(--ok)]" : "bg-[var(--bad-tint)] text-[var(--bad)]"}`}>
                        {notification.message}
                    </div>
                )}

                <form onSubmit={handleForgotPasswordSubmit} className="space-y-6">
                    {/* Step 1: Email Input */}
                    {forgotPasswordStep === 1 && (
                        <>
                            <div className="space-y-2">
                                <label className="block px-1 text-[13px] font-medium text-[var(--ink-2)]">Adresse email</label>
                                <input
                                    type="email"
                                    value={forgotEmail}
                                    onChange={(e) => setForgotEmail(e.target.value)}
                                    placeholder="vous@exemple.com"
                                    className="h-[54px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                                    required
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={isLoading}
                                className="w-full h-[52px] bg-[#1f4fd8] hover:bg-[#24407e] text-white text-[15px] font-semibold rounded-2xl shadow-[0_8px_20px_-8px_rgba(31,79,216,0.55)] soft-press disabled:opacity-70"
                            >
                                Envoyer le code OTP
                            </button>

                            <div className="text-center pt-4">
                                <button
                                    type="button"
                                    onClick={() => handleBackToLogin()}
                                    className="text-[14px] font-semibold text-[var(--info)]"
                                >
                                    ← Retour à la connexion
                                </button>
                            </div>
                        </>
                    )}

                    {/* Step 2: OTP Entry */}
                    {forgotPasswordStep === 2 && (
                        <>
                            <div className="space-y-4">
                                <label className="block px-1 text-[13px] font-medium text-[var(--ink-2)]">Entrez le code à 4 chiffres</label>
                                <div className="flex gap-2 sm:gap-3 justify-center">
                                    {otp.map((digit, index) => (
                                        <input
                                            key={index}
                                            ref={otpRefs[index]}
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={1}
                                            value={digit}
                                            onChange={(e) => handleOtpChange(index, e.target.value)}
                                            onKeyDown={(e) => handleOtpKeyDown(index, e)}
                                            className="h-14 w-14 rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] text-center text-2xl font-bold text-[var(--ink)] outline-none transition focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                                        />
                                    ))}
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={isLoading}
                                className="w-full h-[52px] bg-[#1f4fd8] hover:bg-[#24407e] text-white text-[15px] font-semibold rounded-2xl shadow-[0_8px_20px_-8px_rgba(31,79,216,0.55)] soft-press disabled:opacity-70"
                            >
                                Vérifier le code
                            </button>

                            <div className="text-center space-y-2 pt-2">
                                <p className="text-[14px] text-[var(--ink-2)]">Pas reçu de code ?</p>
                                <button
                                    type="button"
                                    onClick={handleResendOtp}
                                    disabled={resendTimer > 0}
                                    className={`text-sm font-semibold ${resendTimer > 0 ? 'text-[var(--ink-3)] cursor-not-allowed' : 'text-[var(--info)]'}`}
                                >
                                    {resendTimer > 0 ? `Renvoyer dans ${resendTimer}s` : 'Renvoyer le code'}
                                </button>
                            </div>
                        </>
                    )}

                    {/* Step 3: New Password */}
                    {forgotPasswordStep === 3 && (
                        <>
                            <div className="space-y-5">
                                <div className="space-y-2">
                                    <label className="block px-1 text-[13px] font-medium text-[var(--ink-2)]">Nouveau mot de passe</label>
                                    <div className="relative">
                                        <input
                                            type={showNewPassword ? "text" : "password"}
                                            value={newPassword}
                                            onChange={(e) => setNewPassword(e.target.value)}
                                            placeholder="ex: Tim00225@"
                                            className="h-[54px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowNewPassword(!showNewPassword)}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-[var(--ink-3)] transition hover:bg-[var(--soft-muted)]"
                                        >
                                            {showNewPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="block px-1 text-[13px] font-medium text-[var(--ink-2)]">Confirmer le mot de passe</label>
                                    <div className="relative">
                                        <input
                                            type={showConfirmPassword ? "text" : "password"}
                                            value={confirmNewPassword}
                                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                                            placeholder="ex: Tim00225@"
                                            className="h-[54px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-[var(--ink-3)] transition hover:bg-[var(--soft-muted)]"
                                        >
                                            {showConfirmPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={isLoading}
                                className="w-full h-[52px] bg-[#1f4fd8] hover:bg-[#24407e] text-white text-[15px] font-semibold rounded-2xl shadow-[0_8px_20px_-8px_rgba(31,79,216,0.55)] soft-press disabled:opacity-70"
                            >
                                Mettre à jour le mot de passe
                            </button>
                        </>
                    )}

                    {/* Step 4: Success Message */}
                    {forgotPasswordStep === 4 && (
                        <>
                            <div className="text-center py-8">
                                <div className="w-16 h-16 bg-[var(--ok-tint)] rounded-full flex items-center justify-center mx-auto mb-4 animate-soft-pop">
                                    <svg className="w-8 h-8 text-[var(--ok)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                </div>
                                <p className="text-lg font-semibold mb-1">C'est fait !</p>
                                <p className="text-[var(--ink-2)]">Votre mot de passe a été changé avec succès</p>
                            </div>

                            <button
                                type="button"
                                onClick={() => handleBackToLogin(true)}
                                className="w-full h-[52px] bg-[#1f4fd8] hover:bg-[#24407e] text-white text-[15px] font-semibold rounded-2xl shadow-[0_8px_20px_-8px_rgba(31,79,216,0.55)] soft-press"
                            >
                                Retour à la connexion
                            </button>
                        </>
                    )}
                </form>
            </div>
        );
    }

    // Regular login form
    return (
        <div className="w-full max-w-md mx-auto text-[var(--ink)]">
            {/* Header content matches image */}
            <div className="mb-7">
                <h1 className="text-[28px] font-bold tracking-tight mb-1">Bon retour 👋</h1>
                <p className="text-[15px] text-[var(--ink-2)]">Connectez-vous pour gérer vos dépôts et retraits.</p>
            </div>

            {/* Notification */}
            {notification && (
                <div className={`mb-5 rounded-2xl px-4 py-3 text-[14px] font-medium animate-soft-rise ${notification.type === "success" ? "bg-[var(--ok-tint)] text-[var(--ok)]" : "bg-[var(--bad-tint)] text-[var(--bad)]"}`}>
                    {notification.message}
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">

                {/* Email Field */}
                <div className="space-y-2">
                    <label className="block px-1 text-[13px] font-medium text-[var(--ink-2)]">Email</label>
                    <input
                        type="text"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="vous@exemple.com"
                        className="h-[54px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                        required
                    />
                </div>

                {/* Password Field */}
                <div className="space-y-2">
                    <label className="block px-1 text-[13px] font-medium text-[var(--ink-2)]">Mot de passe</label>
                    <div className="relative">
                        <input
                            type={showPassword ? "text" : "password"}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Votre mot de passe"
                            className="h-[54px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 text-[16px] text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-3)] focus:border-[#1f4fd8] focus:ring-4 focus:ring-[#1f4fd8]/10"
                            required
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-[var(--ink-3)] transition hover:bg-[var(--soft-muted)]"
                        >
                            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                        </button>
                    </div>
                </div>

                {/* Remember Me & Forgot Password */}
                <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center space-x-2.5 cursor-pointer group">
                        <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="h-5 w-5 cursor-pointer rounded-md accent-[#1f4fd8]"
                        />
                        <span className="text-[14px] font-medium text-[var(--ink-2)]">Se souvenir de moi</span>
                    </label>

                    <button
                        type="button"
                        onClick={() => setIsForgotPassword(true)}
                        className="text-[14px] font-semibold text-[var(--info)]"
                    >
                        Mot de passe oublié ?
                    </button>
                </div>

                {/* Submit Button */}
                <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-[52px] bg-[#1f4fd8] hover:bg-[#24407e] text-white text-[15px] font-semibold rounded-2xl shadow-[0_8px_20px_-8px_rgba(31,79,216,0.55)] soft-press disabled:opacity-70 disabled:cursor-not-allowed"
                >
                    {isLoading ? 'Connexion...' : 'Connexion'}
                </button>

                {/* Google Login Button */}
                <div className="relative my-4 flex items-center">
                    <div className="flex-grow border-t border-[var(--soft-line)]"></div>
                    <span className="mx-3 text-[12px] font-medium text-[var(--ink-3)]">ou</span>
                    <div className="flex-grow border-t border-[var(--soft-line)]"></div>
                </div>
                <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={isGoogleLoading}
                    className="soft-press flex h-[52px] w-full items-center justify-center gap-3 rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] font-semibold text-[var(--ink)] shadow-[var(--soft-shadow)] disabled:opacity-70"
                >
                    {isGoogleLoading ? (
                        <span className="text-sm">Connexion en cours...</span>
                    ) : (
                        <>
                            <svg className="w-5 h-5" viewBox="0 0 24 24">
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                            </svg>
                            <span className="text-sm">Continuer avec Google</span>
                        </>
                    )}
                </button>

                {/* Register Link */}
                <div className="pt-6 text-center">
                    <p className="text-[14px] text-[var(--ink-2)]">
                        Vous n'avez pas de compte?{' '}
                        <Link href="/register" className="font-semibold text-[var(--info)]">
                            S'inscrire
                        </Link>
                    </p>
                </div>
            </form>
        </div>
    );
}
