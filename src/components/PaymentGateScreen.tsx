import React, { useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Landmark,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import type { PaymentMethod, PaymentPlanId, PaymentStatusInfo } from '../types';
import { QrScannerModal } from './QrScannerModal';

interface PaymentGateScreenProps {
  onPaymentCompleted: (payment: PaymentStatusInfo) => void;
  onOpenAdminLogin: () => void;
}

const PLANS: Array<{
  id: PaymentPlanId;
  title: string;
  price: string;
  badge?: string;
  features: string[];
}> = [
  {
    id: 'monthly',
    title: '2 Months Access',
    price: '₹199',
    badge: 'Popular',
    features: ['One-time Payment (एक बार)', '2 Months Validity', 'Full AI & Smart Controls'],
  },
  {
    id: 'yearly',
    title: '1 Year Access',
    price: '₹1,499',
    badge: 'Best Value',
    features: ['One-time Payment (एक बार)', '1 Year Validity', 'Priority Gemini Voice'],
  },
  {
    id: 'lifetime',
    title: 'Lifetime Pass',
    price: '₹2,999',
    features: ['One-time Payment (एक बार)', 'Lifetime Validity', 'Unlimited Assistant Access'],
  },
];

export const PaymentGateScreen: React.FC<PaymentGateScreenProps> = ({
  onPaymentCompleted,
  onOpenAdminLogin,
}) => {
  const [planId, setPlanId] = useState<PaymentPlanId>('monthly');
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [payerEmail, setPayerEmail] = useState('');
  const [paymentRef, setPaymentRef] = useState('8930847747@yapl');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText('8930847747@yapl');
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore if clipboard permission not granted
    }
  };

  const handleMethodChange = (next: PaymentMethod) => {
    setMethod(next);
    setError(null);
    if (next === 'upi') setPaymentRef('8930847747@yapl');
    else if (next === 'card') setPaymentRef('4242');
    else setPaymentRef('HDFC Bank');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/payment/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId,
          method,
          payerEmail,
          paymentReference: paymentRef,
        }),
      });
      const data = (await res.json()) as {
        paymentCompleted?: boolean;
        payment?: PaymentStatusInfo;
        error?: string;
      };
      if (!res.ok || !data.paymentCompleted || !data.payment) {
        throw new Error(data.error || 'Payment could not be verified.');
      }
      onPaymentCompleted(data.payment);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Payment failed. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedPlan = PLANS.find((p) => p.id === planId) ?? PLANS[0];

  return (
    <div className="min-h-screen bg-[#030812] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-xl hud-panel rounded-3xl p-5 sm:p-7 border border-cyan-500/25 shadow-[0_0_50px_rgba(6,182,212,0.12)] space-y-5 relative">
        {/* Progress Header */}
        <div className="flex items-center justify-between gap-3 border-b border-cyan-500/15 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-wider text-cyan-200">
                CHIKKI ACCESS
              </h1>
              <p className="text-xs text-slate-400">
                ⚡ पहले पेमेंट होगा, तब गूगल और ईमेल लॉगिन खुलेगा · Step 1 of 2
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-medium">
            <span className="px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-400/40">
              1. Payment
            </span>
            <span className="text-slate-600">→</span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-slate-500 border border-slate-800">
              2. Google/Email Login
            </span>
          </div>
        </div>

        {/* Mandatory Payment Notice */}
        <div className="rounded-2xl bg-cyan-500/10 border border-cyan-400/25 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-cyan-200">
          <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            <strong>पेमेंट अनिवार्य है:</strong> पहले ₹199 का पेमेंट पूरा करें। पेमेंट सफल होने के बाद ही गूगल लॉगिन और ईमेल साइन अप खुलेगा। अगर पहले पेमेंट नहीं किया, तो लॉगिन नहीं होगा।
          </span>
        </div>

        {/* Plans */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {PLANS.map((plan) => {
            const active = plan.id === planId;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setPlanId(plan.id)}
                className={`text-left rounded-2xl p-3.5 border transition-all ${
                  active
                    ? 'bg-cyan-500/15 border-cyan-400/60 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                    : 'bg-slate-900/70 border-slate-800 hover:border-cyan-500/30'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-slate-300">{plan.title}</span>
                  {plan.badge && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                      {plan.badge}
                    </span>
                  )}
                </div>
                <div className="text-lg font-bold text-cyan-100 mt-1">{plan.price}</div>
                <ul className="mt-2 space-y-1">
                  {plan.features.map((feat) => (
                    <li key={feat} className="text-[11px] text-slate-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-cyan-400 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        {/* Payment Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="block text-xs font-medium text-slate-300">Payment Method</span>
              {method === 'upi' && (
                <button
                  type="button"
                  onClick={() => setShowScanner(true)}
                  className="flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 bg-cyan-500/15 px-2.5 py-1 rounded-lg border border-cyan-400/30 transition-colors"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Scan QR Code</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'upi', label: 'UPI', icon: Smartphone },
                  { id: 'card', label: 'Card', icon: CreditCard },
                  { id: 'netbanking', label: 'NetBanking', icon: Landmark },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = method === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMethodChange(item.id)}
                    className={`min-h-[42px] rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
                        : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {method === 'upi' && (
            <div className="rounded-2xl bg-gradient-to-b from-slate-900/90 via-slate-900/60 to-slate-950 border border-cyan-500/30 p-4 flex flex-col items-center text-center space-y-3 shadow-[0_0_30px_rgba(6,182,212,0.12)]">
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
                  <QrCode className="w-4 h-4 text-cyan-400" />
                  <span>Official Payment QR Code</span>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {selectedPlan.price} · One-time ({selectedPlan.title})
                </span>
              </div>

              {/* The User-uploaded Official QR code image */}
              <div className="relative p-2.5 rounded-2xl bg-white border-2 border-cyan-400/60 shadow-[0_0_20px_rgba(34,211,238,0.25)] flex flex-col items-center justify-center">
                <img
                  src="/assets/aistudio/Screenshot_2026_1203_171145_0323ffa7.png"
                  alt="UPI QR Code - 8930847747@yapl"
                  className="w-44 h-44 sm:w-52 sm:h-52 object-contain rounded-xl"
                />
              </div>

              <div className="space-y-1.5 w-full">
                <p className="text-xs text-slate-300 font-medium">
                  किसी भी UPI ऐप (GPay, PhonePe, Paytm, Amazon Pay) से स्कैन करें
                </p>
                <div className="flex items-center justify-center gap-2">
                  <div className="text-xs font-mono font-bold text-cyan-300 bg-slate-950 px-3 py-1.5 rounded-xl border border-cyan-500/30">
                    UPI ID: 8930847747@yapl
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="text-xs px-2.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 flex items-center gap-1 transition-colors"
                    title="Copy UPI ID"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="w-full pt-1">
                <button
                  type="button"
                  onClick={() => setShowScanner(true)}
                  className="w-full py-2 px-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/30 text-xs font-medium text-cyan-300 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-cyan-400" />
                  <span>कैमरा स्कैनर खोलें / दूसरा QR स्कैन करें</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs text-slate-300">
                {method === 'upi'
                  ? 'UPI ID'
                  : method === 'card'
                    ? 'Card Last 4 Digits'
                    : 'Bank Name'}
              </span>
              <input
                type="text"
                required
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder={
                  method === 'upi'
                    ? 'name@upi'
                    : method === 'card'
                      ? '4242'
                      : 'HDFC / SBI / ICICI'
                }
                className="w-full h-11 px-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs text-slate-300">Receipt Email (Optional)</span>
              <input
                type="email"
                value={payerEmail}
                onChange={(e) => setPayerEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            <span>
              {submitting
                ? 'Verifying Payment...'
                : `Pay ${selectedPlan.price} & Unlock Google / Email Login`}
            </span>
          </button>

          <div className="relative flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Server-verified payment gate unlocks login immediately upon completion.</span>
            {/* Secret invisible admin box in bottom right corner */}
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="absolute right-0 bottom-0 w-8 h-8 opacity-0 cursor-default focus:opacity-20 focus:outline-none"
              aria-label="Secret Admin Access"
              title=""
            />
          </div>
        </form>
      </div>

      {showScanner && (
        <QrScannerModal
          onScanSuccess={(code) => {
            setPaymentRef(code);
            setShowScanner(false);
          }}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  );
};
