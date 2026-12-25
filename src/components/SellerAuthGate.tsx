import { useEffect, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import { createContext, useContext } from "react";
import { decodeCatalog } from "../lib/catalog";
import { LockKeyhole, Mail, ShoppingBag } from "lucide-react";

// These are public browser credentials. Supabase RLS, never this key, protects data.
const supabaseUrl = "https://rdqfukogvmoxyicsrbmg.supabase.co";
const supabasePublishableKey = "sb_publishable_eL44qEf3lQ4Z7fZy6cxIwA_aaC2lj2p";

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

type Mode = "login" | "signup" | "reset" | "recovery";

const SellerSessionContext = createContext<Session | null>(null);
export function useSellerSession() { return useContext(SellerSessionContext); }

export function SellerAuthGate({ children }: { children: React.ReactNode }) {
  const isBuyerLink = typeof window !== "undefined" && Boolean(decodeCatalog(window.location.hash));
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!isBuyerLink);
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isBuyerLink) return;
    let alive = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!alive) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!alive) return;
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
  if (session && mode !== "recovery") return <SellerSessionContext.Provider value={session}><div className="relative"><div className="fixed right-3 top-3 z-[80]"><button className="rounded-full border border-line bg-white/95 px-3 py-2 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur hover:text-forest" onClick={() => void supabase.auth.signOut()}>Sign out</button></div>{children}</div></SellerSessionContext.Provider>;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "signup") {
        if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (authError) throw authError;
        if (data.session) setNotice("Your account is ready. Opening your seller workspace…");
        else setNotice("Check your email for the confirmation link, then return here to log in.");
      } else if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        });
        if (authError) throw authError;
        setNotice("If an account exists for that email, a password-reset link is on its way.");
      } else {
        if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
        if (password !== confirmPassword) throw new Error("The passwords do not match.");
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setNotice("Password updated. You can continue to your seller workspace.");
        setMode("login"); setPassword(""); setConfirmPassword("");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "signup" ? "Create your seller account" : mode === "reset" ? "Reset your password" : mode === "recovery" ? "Choose a new password" : "Welcome back";
  const description = mode === "signup" ? "Your shop account will be ready to sync across devices." : mode === "reset" ? "We’ll email you a secure password-reset link." : mode === "recovery" ? "Choose a new password for your QuickCart account." : "Log in to manage your WhatsApp storefront.";

  return <AuthShell>
    <div className="mb-7 flex items-center gap-3">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-forest text-white"><ShoppingBag size={22}/></div>
      <div><p className="text-xl font-extrabold tracking-tight text-ink">quickcart<span className="text-forest">.wa</span></p><p className="text-xs text-slate-500">Seller workspace</p></div>
    </div>
    <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
    <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
    <form className="mt-6 space-y-4" onSubmit={submit}>
      {mode !== "recovery" && <label className="block"><span className="mb-2 block text-sm font-medium text-slate-700">Email address</span><span className="relative block"><Mail className="pointer-events-none absolute left-3 top-3.5 text-slate-400" size={17}/><input className="field pl-10" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></span></label>}
      {mode !== "reset" && <label className="block"><span className="mb-2 block text-sm font-medium text-slate-700">{mode === "recovery" ? "New password" : "Password"}</span><span className="relative block"><LockKeyhole className="pointer-events-none absolute left-3 top-3.5 text-slate-400" size={17}/><input className="field pl-10" type="password" required minLength={8} autoComplete={mode === "signup" ? "new-password" : mode === "recovery" ? "new-password" : "current-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></span></label>}
      {mode === "recovery" && <label className="block"><span className="mb-2 block text-sm font-medium text-slate-700">Confirm new password</span><input className="field" type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter it again"/></label>}
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-mint/60 p-3 text-sm leading-5 text-forest">{notice}</p>}
      <button className="primary-btn w-full justify-center py-3.5" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : mode === "recovery" ? "Update password" : "Log in"}</button>
    </form>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
      {mode === "login" && <><button className="font-semibold text-forest" onClick={()=>{setMode("signup");setError("");setNotice("");}}>Create account</button><button className="text-slate-500 hover:text-forest" onClick={()=>{setMode("reset");setError("");setNotice("");}}>Forgot password?</button></>}
      {mode !== "login" && <button className="font-semibold text-forest" onClick={()=>{setMode("login");setError("");setNotice("");}}>Back to login</button>}
    </div>
    <p className="mt-7 border-t border-line pt-5 text-xs leading-5 text-slate-400">Your seller workspace is protected by Supabase authentication and database access policies. Customer storefront links remain public.</p>
  </AuthShell>;
}

function AuthShell({ children }: { children: React.ReactNode }) {
  return <main className="grid min-h-screen place-items-center bg-paper px-4 py-10"><section className="w-full max-w-md rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-9">{children}</section></main>;
}
