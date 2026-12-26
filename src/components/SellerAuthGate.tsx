import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import { createContext, useContext } from "react";
import { decodeCatalog } from "../lib/catalog";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Phone,
  ShoppingBag,
  Store,
  UserRound,
} from "lucide-react";

// These are public browser credentials. Supabase RLS, never this key, protects data.
const arrivedFromSignupConfirmation = typeof window !== "undefined" && new URLSearchParams(window.location.hash.slice(1)).get("type") === "signup";

const supabaseUrl = "https://rdqfukogvmoxyicsrbmg.supabase.co";
const supabasePublishableKey = "sb_publishable_eL44qEf3lQ4Z7fZy6cxIwA_aaC2lj2p";

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

type Mode = "login" | "signup" | "verify" | "reset" | "recovery";

const SellerSessionContext = createContext<Session | null>(null);
export function useSellerSession() { return useContext(SellerSessionContext); }

export function SellerAuthGate({ children }: { children: React.ReactNode }) {
  const isBuyerLink = typeof window !== "undefined" && (Boolean(decodeCatalog(window.location.hash)) || new URLSearchParams(window.location.search).has("track") || new URLSearchParams(window.location.search).has("delivery"));
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!isBuyerLink);
  const [mode, setMode] = useState<Mode>("login");
  const [fullName, setFullName] = useState("");
  const [shopName, setShopName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const confirmationReturnRef = useRef<"pending" | "handled" | null>(null);

  useEffect(() => {
    if (isBuyerLink) return;
    let alive = true;
    const returnedFromConfirmation = arrivedFromSignupConfirmation || new URLSearchParams(window.location.search).get("email_confirmed") === "1";
    if (returnedFromConfirmation) {
      confirmationReturnRef.current = "pending";
      window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
      setMode("login");
      setNotice("Email confirmed successfully. Your QuickCart account is ready — log in below.");
    }

    supabase.auth.getSession().then(async ({ data, error: sessionError }) => {
      if (!alive) return;
      if (sessionError) setError(sessionError.message);
      if (confirmationReturnRef.current) {
        confirmationReturnRef.current = "handled";
        if (data.session) await supabase.auth.signOut();
        if (alive) setSession(null);
      } else {
        setSession(data.session);
      }
      if (alive) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!alive) return;
      if (confirmationReturnRef.current === "pending" && event === "SIGNED_IN") {
        confirmationReturnRef.current = "handled";
        setSession(null);
        void supabase.auth.signOut();
        return;
      }
      if (confirmationReturnRef.current === "handled" && event === "SIGNED_OUT") {
        confirmationReturnRef.current = null;
        setSession(null);
        return;
      }
      setSession(nextSession);
      if (event === "PASSWORD_RECOVERY") setMode("recovery");
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [isBuyerLink]);

  if (isBuyerLink) return <>{children}</>;
  if (loading) return <AuthShell><p className="text-sm text-slate-500">Checking your secure seller session…</p></AuthShell>;
  if (session && mode !== "recovery") {
    return <SellerSessionContext.Provider value={session}>
      <div className="relative">
        <div className="fixed right-3 top-3 z-[80]">
          <button className="rounded-full border border-line bg-white/95 px-3 py-2 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur hover:text-forest" onClick={() => void supabase.auth.signOut()}>Sign out</button>
        </div>
        {children}
      </div>
    </SellerSessionContext.Provider>;
  }

  function clearFeedback() { setError(""); setNotice(""); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    clearFeedback();
    try {
      if (mode === "verify") {
        if (!/^\d{8}$/.test(emailOtp.trim())) throw new Error("Enter the 8-digit code from your email.");
        const { data, error: verifyError } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: emailOtp.trim(),
          type: "signup",
        });
        if (verifyError) throw verifyError;
        if (data.session) setSession(data.session);
        setEmailOtp("");
        setNotice("Email verified successfully. Your QuickCart seller account is ready.");
        setMode("login");
      } else if (mode === "signup") {
        if (fullName.trim().length < 2) throw new Error("Enter your full name.");
        if (shopName.trim().length < 2) throw new Error("Enter your shop or business name.");
        if (!/^\d{10}$/.test(whatsapp.trim())) throw new Error("Enter a valid 10-digit WhatsApp number.");
        if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
        if (password !== confirmPassword) throw new Error("The passwords do not match.");

        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: fullName.trim(),
              shop_name: shopName.trim(),
              whatsapp: whatsapp.trim(),
            },
          },
        });
        if (authError) throw authError;
        if (data.session) {
          setNotice("Your account is ready. Opening your seller workspace…");
        } else {
          setMode("verify");
          setNotice("");
        }
      } else if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        });
        if (authError) throw authError;
        setNotice("If an account exists for that email, a password-reset link is on its way.");
      } else if (mode === "recovery") {
        if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
        if (password !== confirmPassword) throw new Error("The passwords do not match.");
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setNotice("Password updated. You can now log in with your new password.");
        setMode("login");
        setPassword("");
        setConfirmPassword("");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setBusy(true);
    clearFeedback();
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      if (resendError) throw resendError;
      setNotice("A fresh confirmation email has been requested. Check your inbox and spam folder.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not resend the confirmation email.");
    } finally {
      setBusy(false);
    }
  }

  const isSignup = mode === "signup";
  const isVerify = mode === "verify";
  const isReset = mode === "reset";
  const isRecovery = mode === "recovery";
  const title = isSignup ? "Create your seller account" : isReset ? "Reset your password" : isRecovery ? "Choose a new password" : "Welcome back";
  const description = isSignup
    ? "Set up your seller profile to start building your QuickCart storefront."
    : isReset
      ? "We’ll email you a secure password-reset link."
      : isRecovery
        ? "Choose a new password for your QuickCart account."
        : "Log in to manage your WhatsApp storefront.";

  return <AuthShell>
    <div className="mb-7 flex items-center gap-3">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-forest text-white"><ShoppingBag size={22}/></div>
      <div>
        <p className="text-xl font-extrabold tracking-tight text-ink">quickcart<span className="text-forest">.wa</span></p>
        <p className="text-xs text-slate-500">Seller workspace</p>
      </div>
    </div>

    {isVerify ? (
      <div>
        <div className="mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-mint/60 text-forest"><Mail size={27}/></div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-forest">One last step</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">Verify your email</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">We’ve sent an 8-digit verification code to <strong className="break-all text-slate-700">{email}</strong>.</p>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="block"><span className="mb-2 block text-sm font-medium text-slate-700">Email verification code</span><input className="field text-center text-2xl font-bold tracking-[0.45em]" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" maxLength={8} required value={emailOtp} onChange={e=>setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="••••••••"/></label>
          {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {notice && <p role="status" className="rounded-xl bg-mint/60 p-3 text-sm leading-5 text-forest">{notice}</p>}
          <button className="primary-btn w-full justify-center py-3.5" disabled={busy}>{busy ? "Verifying…" : "Verify email & continue"}</button>
        </form>
        <button type="button" className="mt-4 w-full text-sm font-semibold text-forest disabled:opacity-50" disabled={busy} onClick={() => void resendConfirmation()}>{busy ? "Sending…" : "Resend code"}</button>
        <p className="mt-4 text-center text-xs leading-5 text-slate-400">Enter the latest code sent to your inbox. Check spam or junk if you can’t find it.</p>
      </div>
    ) : (
      <>
        <div className="mb-5 flex items-center gap-2">
          <span className="rounded-full bg-mint/60 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-forest">{isSignup ? "New seller" : isReset || isRecovery ? "Account help" : "Seller login"}</span>
          {!isSignup && !isReset && !isRecovery && <span className="text-xs text-slate-400">Secure access to your shop</span>}
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>

        <form className="mt-6 space-y-4" onSubmit={submit}>
          {isSignup && <>
            <Field label="Your full name" icon={<UserRound size={17}/>}><input className="field pl-10" type="text" autoComplete="name" required minLength={2} maxLength={80} value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="e.g. Asha Kumar"/></Field>
            <Field label="Shop or business name" icon={<Store size={17}/>}><input className="field pl-10" type="text" autoComplete="organization" required minLength={2} maxLength={80} value={shopName} onChange={e=>setShopName(e.target.value)} placeholder="e.g. Asha’s Homemade Snacks"/></Field>
            <Field label="WhatsApp number" icon={<Phone size={17}/>}><input className="field pl-10" type="tel" inputMode="numeric" autoComplete="tel-national" required pattern="[0-9]{10}" maxLength={10} value={whatsapp} onChange={e=>setWhatsapp(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit mobile number"/></Field>
          </>}
          {!isRecovery && <Field label="Email address" icon={<Mail size={17}/>}><input className="field pl-10" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></Field>}
          {!isReset && <Field label={isRecovery ? "New password" : "Password"} icon={<LockKeyhole size={17}/>}><div className="relative"><input className="field has-toggle" type={showPassword ? "text" : "password"} required minLength={8} autoComplete={isSignup || isRecovery ? "new-password" : "current-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/><button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-forest focus-visible:outline-2 focus-visible:outline-forest" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></Field>}
          {(isSignup || isRecovery) && <Field label="Confirm password" icon={<LockKeyhole size={17}/>}><div className="relative"><input className="field has-toggle" type={showConfirmPassword ? "text" : "password"} required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter your password again"/><button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-forest focus-visible:outline-2 focus-visible:outline-forest" aria-label={showConfirmPassword ? "Hide password" : "Show password"} aria-pressed={showConfirmPassword} onClick={()=>setShowConfirmPassword(v=>!v)}>{showConfirmPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></Field>}
          {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {notice && <p role="status" className="rounded-xl bg-mint/60 p-3 text-sm leading-5 text-forest">{notice}</p>}
          <button className="primary-btn w-full justify-center py-3.5" disabled={busy}>{busy ? "Please wait…" : isSignup ? "Create seller account" : isReset ? "Send reset link" : isRecovery ? "Update password" : "Log in to QuickCart"}</button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
          {mode === "login" && <>
            <button type="button" className="font-semibold text-forest" onClick={()=>{setMode("signup");clearFeedback();setPassword("");setConfirmPassword("");}}>Create a seller account</button>
            <button type="button" className="text-slate-500 hover:text-forest" onClick={()=>{setMode("reset");clearFeedback();}}>Forgot password?</button>
          </>}
          {mode !== "login" && <button type="button" className="inline-flex items-center gap-1 font-semibold text-forest" onClick={()=>{setMode("login");clearFeedback();setPassword("");setConfirmPassword("");}}><ArrowLeft size={15}/> Back to login</button>}
        </div>
        {isSignup && <p className="mt-5 rounded-xl bg-paper p-3 text-xs leading-5 text-slate-500">We’ll send an 8-digit code to your email. Your seller account will be ready after you verify it.</p>}
      </>
    )}

    <p className="mt-7 border-t border-line pt-5 text-xs leading-5 text-slate-400">Your seller workspace is protected by Supabase authentication and database access policies. Customer storefront links remain public.</p>
  </AuthShell>;
}

function Field({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) {
  return <label className="block">
    <span className="mb-2 block text-sm font-medium text-slate-700">{label}</span>
    <span className="relative block">
      <span className="pointer-events-none absolute left-3 top-3.5 text-slate-400">{icon}</span>
      {children}
    </span>
  </label>;
}

function AuthShell({ children }: { children: React.ReactNode }) {
  return <main className="grid min-h-screen place-items-center bg-paper px-4 py-10"><section className="w-full max-w-md rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-9">{children}</section></main>;
}
