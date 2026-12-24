"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/admin/lib/client";

const WAIT = 60;

/** Email address first, then the 6-digit code sent to it. The second step replaces `children`, the rest of the card. */
export function EmailLogin({ post, children }: { post: string | null; children: ReactNode }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
      return false;
    }
    return true;
  }

  async function send() {
    const ok = await run(async () => { await api("/auth/email", "POST", { email }); });
    if (!ok) return;
    setBusy(false);
    setSent(true);
    setCode("");
    setWait(WAIT);
    codeInput.current?.focus();
  }

  async function verify(value: string) {
    const ok = await run(async () => {
      const { url } = await api<{ url: string }>("/auth/email/verify", "POST", { email, code: value, post });
      window.location.replace(url); // stays busy until the next page opens
    });
    if (ok) return;
    setCode("");
    codeInput.current?.focus();
  }

  const submit = (work: () => void) => (e: FormEvent) => { e.preventDefault(); if (!busy) work(); };
  const alert = error && <p className="login__error" role="alert"><Icon name="alert" size={15} /> {error}</p>;

  if (!sent) return (
    <>
      {children}
      <div className="divider">or</div>
      <form className="login__form" onSubmit={submit(send)}>
        <input className="input" type="email" name="email" autoComplete="email" required maxLength={200} aria-label="Email" placeholder="Enter your email"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? "Sending…" : "Continue with email"}</button>
        {alert}
      </form>
    </>
  );

  return (
    <form className="login__form login__check" onSubmit={submit(() => verify(code))}>
      <div>
        <h1>Check your email</h1>
        <p>Enter the 6-digit code sent to<br /><b>{email}</b></p>
      </div>
      <p>
        Not seeing the email?{" "}
        {wait ? <span className="login__wait">Send again in {wait}s</span> : <button type="button" className="login__link" disabled={busy} onClick={send}>Send again</button>}
        <br />
        Wrong email? <button type="button" className="login__link" disabled={busy} onClick={() => { setSent(false); setError(""); }}>Change email address</button>
      </p>
      <input ref={codeInput} autoFocus className="input" name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" title="6 digits"
        aria-label="Verification code" placeholder="Enter verification code" value={code} readOnly={busy} onChange={(e) => {
          const next = e.target.value.replace(/\D/g, "").slice(0, 6);
          setCode(next);
          if (next.length === 6 && code.length < 6) void verify(next);
        }} />
      <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      {alert}
    </form>
  );
}
