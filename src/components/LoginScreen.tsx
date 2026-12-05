import React, { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { AccessUser, PaymentStatusInfo } from '../types';
import {
  auth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithRedirect,
  getRedirectResult,
  googleProvider,
  db,
  doc,
  setDoc,
} from '../firebase';

interface LoginScreenProps {
  isAdminMode: boolean;
  payment: PaymentStatusInfo | null;
  requiresAccountSetup: boolean;
  onAuthenticated: (token: string, user: AccessUser) => void;
  onBack: () => void;
  onRefresh: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  isAdminMode,
  payment,
  requiresAccountSetup,
  onAuthenticated,
  onBack,
  onRefresh,
}) => {
  const isPaid = isAdminMode || Boolean(payment && payment.completed);

  const [setupMode, setSetupMode] = useState(requiresAccountSetup);
  const [name, setName] = useState('');
  const [email, setEmail] = useState(payment?.payerEmail ?? '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showGoogleError = (err: unknown) => {
    const rawMsg = err instanceof Error ? err.message : 'Google authentication failed.';
    const cleanMsg = rawMsg.includes('popup-closed-by-user')
      ? 'Google sign-in popup बंद हो गया। अब सुरक्षित redirect sign-in इस्तेमाल करें।'
      : rawMsg.includes('cancelled-popup-request')
        ? 'Sign in request cancelled. Please try again.'
        : rawMsg.includes('auth/unauthorized-domain')
          ? 'इस वेबसाइट का domain Firebase में authorized नहीं है। Firebase Console में current domain जोड़ें।'
          : rawMsg;
    setError(cleanMsg);
  };

  const finishGoogleSignIn = async (user: FirebaseUser) => {
      const userEmail = (user.email ?? '').toLowerCase();
      const userName = user.displayName || userEmail.split('@')[0] || 'Chikki User';

      if (isAdminMode && userEmail !== 'pikik6426@gmail.com') {
        throw new Error(
          'Unauthorized: केवल रजिस्टर्ड एडमिनिस्ट्रेटर ईमेल (pikik6426@gmail.com) ही एडमिन पोर्टल एक्सेस कर सकती है।'
        );
      }

      // Verify payment with server and exchange for session token
      const res = await fetch('/api/auth/session-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: userEmail,
          name: userName,
          isAdmin: isAdminMode,
        }),
      });

      const data = (await res.json()) as {
        token?: string;
        user?: { name: string; email: string };
        error?: string;
      };

      if (!res.ok || !data.token) {
        throw new Error(
          data.error || 'पहले पेमेंट पूरा करें। बिना पेमेंट के गूगल लॉगिन नहीं हो सकता।'
        );
      }

      // Save user record in Firestore
      try {
        await setDoc(
          doc(db, 'users', user.uid),
          {
            name: userName,
            email: userEmail,
            role: isAdminMode ? 'admin' : 'user',
            provider: 'google',
            photoURL: user.photoURL || '',
            lastLogin: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch {
        // Firestore fallback
      }

      onAuthenticated(data.token, data.user || { name: userName, email: userEmail });
  };

  // Handle the return leg of redirect sign-in after Google sends the browser back.
  useEffect(() => {
    if (!isPaid) return;

    let active = true;
    setGoogleLoading(true);
    void getRedirectResult(auth)
      .then((result) => {
        if (!active || !result?.user) return;
        return finishGoogleSignIn(result.user);
      })
      .catch((err: unknown) => {
        if (active) showGoogleError(err);
      })
      .finally(() => {
        if (active) setGoogleLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isPaid]);

  // 1. Google Sign-In / Sign-Up. Redirect is intentional: it works in desktop browsers,
  // installed PWAs, and embedded previews where OAuth popups are commonly auto-closed.
  const handleGoogleSignIn = async () => {
    setError(null);

    if (!isPaid) {
      setError('🔒 पहले पेमेंट पूरा करें। बिना पेमेंट के गूगल लॉगिन और साइन अप नहीं होगा।');
      return;
    }

    setGoogleLoading(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err: unknown) {
      showGoogleError(err);
      setGoogleLoading(false);
    }
  };

  // 2. Normal Email & Password Sign Up / Login
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Strict gate: If not paid, immediately block Email login/signup
    if (!isPaid) {
      setError('🔒 पहले पेमेंट पूरा करें। बिना पेमेंट के ईमेल लॉगिन और साइन अप नहीं होगा।');
      return;
    }

    setSubmitting(true);

    try {
      const userEmail = email.trim().toLowerCase();
      let userName = name.trim() || userEmail.split('@')[0] || 'Chikki User';

      if (isAdminMode && userEmail !== 'pikik6426@gmail.com') {
        throw new Error(
          'Unauthorized: केवल रजिस्टर्ड एडमिनिस्ट्रेटर ईमेल (pikik6426@gmail.com) ही एडमिन पोर्टल खोल सकती है।'
        );
      }

      let firebaseUid = '';

      // Attempt Firebase client-side auth
      try {
        if (setupMode) {
          const cred = await createUserWithEmailAndPassword(auth, userEmail, password);
          firebaseUid = cred.user.uid;
        } else {
          const cred = await signInWithEmailAndPassword(auth, userEmail, password);
          firebaseUid = cred.user.uid;
          if (cred.user.displayName) userName = cred.user.displayName;
        }
      } catch {
        // Handled smoothly by server fallback
      }

      // Authenticate with server to verify payment and generate session token
      const primaryEndpoint = setupMode ? '/api/auth/setup' : '/api/auth/login';
      let res = await fetch(primaryEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: userName,
          email: userEmail,
          password,
        }),
      });

      // If user clicked "Sign In" but account wasn't registered yet, try setup
      if (!res.ok && res.status === 401 && !setupMode && password.length >= 6) {
        res = await fetch('/api/auth/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: userName,
            email: userEmail,
            password,
          }),
        });
      }
      // If user clicked "Sign Up" but email already exists, try login
      else if (!res.ok && setupMode) {
        res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: userEmail,
            password,
          }),
        });
      }

      const data = (await res.json()) as {
        token?: string;
        user?: { name: string; email: string };
        error?: string;
      };

      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Authentication failed. Please verify your details.');
      }

      // Save user doc in Firestore if UID is available
      if (firebaseUid) {
        try {
          await setDoc(
            doc(db, 'users', firebaseUid),
            {
              name: userName,
              email: userEmail,
              role: isAdminMode ? 'admin' : 'user',
              provider: 'password',
              lastLogin: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch {
          // Firestore rule fallback
        }
      }

      onAuthenticated(data.token, data.user || { name: userName, email: userEmail });
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Authentication failed.';
      const cleanMsg = rawMsg.includes('auth/invalid-credential')
        ? 'Invalid email or password.'
        : rawMsg.includes('auth/email-already-in-use')
          ? 'Email already registered. Switching to login...'
          : rawMsg;
      setError(cleanMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#030812] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md hud-panel rounded-3xl p-5 sm:p-7 border border-cyan-500/25 shadow-[0_0_50px_rgba(6,182,212,0.12)] space-y-4 relative">
        {/* Top Navigation Bar: Back & Refresh */}
        <div className="flex items-center justify-between pb-2 border-b border-cyan-500/10">
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) {
                window.history.back();
              } else {
                onBack();
              }
            }}
            className="flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-400/25"
            aria-label="Go back"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-cyan-200 transition-colors px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800"
            aria-label="Refresh status"
            title="Refresh status"
          >
            <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                isAdminMode
                  ? 'bg-amber-500/15 border border-amber-400/35 text-amber-300'
                  : 'bg-cyan-500/15 border border-cyan-400/35 text-cyan-300'
              }`}
            >
              {isAdminMode ? <ShieldCheck className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="font-display text-base sm:text-lg font-bold tracking-wider text-cyan-200">
                {isAdminMode
                  ? 'ADMIN LOGIN'
                  : !isPaid
                    ? 'ACCESS LOCKED'
                    : setupMode
                      ? 'CREATE CHIKKI ACCOUNT'
                      : 'SIGN IN TO CHIKKI'}
              </h1>
              <p className="text-xs text-slate-400">
                {isAdminMode
                  ? 'एडमिन पोर्टल एक्सेस (Strict Admin Access)'
                  : !isPaid
                    ? 'पहले पेमेंट पूरा करें · लॉगिन लॉक है'
                    : setupMode
                      ? 'पेमेंट पूरा हो गया · गूगल या ईमेल से साइन अप करें'
                      : 'पेमेंट पूरा हो गया · गूगल या ईमेल से लॉगिन करें'}
              </p>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
              isAdminMode
                ? 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                : !isPaid
                  ? 'bg-rose-500/15 text-rose-300 border-rose-400/35'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
            }`}
          >
            {isAdminMode ? 'Admin Portal' : !isPaid ? 'Payment Required' : 'Step 2 of 2'}
          </span>
        </div>

        {/* STRICT LOCK VIEW IF UNPAID */}
        {!isPaid ? (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-5 text-center space-y-4 shadow-[0_0_25px_rgba(245,158,11,0.12)]">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 mx-auto shadow-inner">
              <Lock className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-amber-200">
                असली पेमेंट सत्यापन अनिवार्य है · लॉगिन लॉक है
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed max-w-sm mx-auto">
                पहले UPI QR कोड पर ₹199 भेजें और अपना 12 अंकों का UTR नंबर दर्ज करें। बैंक खाते में राशि आने की पुष्टि होने के बाद ही गूगल लॉगिन और साइन अप खुलेगा।
              </p>
            </div>

            <button
              type="button"
              onClick={onBack}
              className="w-full py-3 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-[0_0_20px_rgba(34,211,238,0.25)]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>← पहले पेमेंट करें व UTR डालें (Pay ₹199 via UPI QR)</span>
            </button>
          </div>
        ) : (
          /* UNLOCKED VIEW: PAYMENT HAS BEEN COMPLETED */
          <>
            {/* Payment Verification Status Badge */}
            {!isAdminMode && (
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-[0_0_15px_rgba(16,185,129,0.1)]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="text-xs">
                    <div className="font-semibold text-emerald-200">
                      Payment Verified · {payment?.amountLabel ?? '₹199 (2 Months - One-time)'}
                    </div>
                    <div className="text-[11px] text-emerald-300/80">
                      पेमेंट पूरा हो चुका है। अब आप गूगल या ईमेल से साइन इन/साइन अप कर सकते हैं।
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 1. GOOGLE SIGN IN BUTTON */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleLoading || submitting}
                className="w-full h-12 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-3 transition-colors shadow-[0_0_20px_rgba(255,255,255,0.15)] disabled:opacity-50"
              >
                {/* Google Multicolor Logo */}
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>
                  {googleLoading
                    ? 'Connecting to Google...'
                    : setupMode
                      ? 'Google से साइन अप करें (Continue with Google)'
                      : 'Google से साइन इन करें (Sign in with Google)'}
                </span>
              </button>
            </div>

            {/* Divider */}
            <div className="relative flex items-center justify-center">
              <div className="border-t border-slate-800 w-full" />
              <span className="bg-[#060E1B] px-3 text-[11px] font-medium text-slate-500 uppercase tracking-wider shrink-0">
                OR USE EMAIL & PASSWORD
              </span>
              <div className="border-t border-slate-800 w-full" />
            </div>

            {/* Mode Switch Tabs: Sign In vs Sign Up */}
            {!isAdminMode && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSetupMode(false);
                    setError(null);
                  }}
                  className={`py-1.5 rounded-lg font-medium transition-colors ${
                    !setupMode
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  लॉगिन करें (Sign In)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSetupMode(true);
                    setError(null);
                  }}
                  className={`py-1.5 rounded-lg font-medium transition-colors ${
                    setupMode
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  नया खाता बनाएं (Sign Up)
                </button>
              </div>
            )}

            {/* 2. EMAIL & PASSWORD FORM */}
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {setupMode && (
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">Your Name</span>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Apna naam likhein"
                      className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-xs text-slate-300">Email Address</span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-300">
                  {setupMode ? 'Create Password (min 6 chars)' : 'Password'}
                </span>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </label>

              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || googleLoading}
                className={`w-full h-11 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
                  isAdminMode
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.2)]'
                }`}
              >
                <span>
                  {submitting
                    ? 'Verifying...'
                    : setupMode
                      ? isAdminMode
                        ? 'Enter Admin Portal'
                        : 'Create Account & Enter'
                      : isAdminMode
                        ? 'Sign In as Admin'
                        : 'Sign In & Enter'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
