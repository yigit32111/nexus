"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "../../utils/supabase/client";
import Link from "next/link";
import { NexusLogo, NexusSplash, NexusWordmark } from "../../components/NexusBrand";
import { safeInternalPath } from "../../lib/core/navigation";
import { Mail, Lock, ArrowRight, Zap, Layers, HelpCircle } from "lucide-react";

function getSiteUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (configuredUrl) return configuredUrl;
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

function LoginForm() {
  const searchParams = useSearchParams();
  const supabase = useMemo(() => createClient(), []);

  const rawNext = searchParams.get("next");
  const nextPath = safeInternalPath(rawNext);
  const callbackError = searchParams.get("auth") === "callback_error";

  const [mode, setMode] = useState<"login" | "register">("login");
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(
    callbackError ? "Doğrulama bağlantısı geçersiz veya süresi dolmuş. Lütfen tekrar dene." : ""
  );

  async function handleReset() {
    const email = emailInput.current?.value ?? "";
    if (!email.trim()) {
      setMessage("Şifre sıfırlama bağlantısı için e-posta adresini yaz.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const siteUrl = getSiteUrl();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${siteUrl}/auth/callback?next=/reset-password`,
      });
      if (error) throw error;
      setMessage("Şifre sıfırlama bağlantısı e-posta adresine gönderildiyse gelen kutunu kontrol et.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "İşlem tamamlanamadı.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    // Read the actual controls, including any browser autofill before hydration.
    const email = emailInput.current?.value ?? "";
    const password = passwordInput.current?.value ?? "";
    setBusy(true);
    setMessage("");

    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        window.location.replace(nextPath);
      } else {
        if (password.length < 6) {
          throw new Error("Şifre en az 6 karakter olmalı.");
        }

        const siteUrl = getSiteUrl();
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${siteUrl}/auth/callback`,
          },
        });

        if (error) throw error;

        if (data.session) {
          window.location.replace(nextPath);
        } else {
          setMessage("Kayıt başarılı! E-posta adresine gelen doğrulama bağlantısına tıkla.");
        }
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell nexus-auth-redesign nexus-gold-atmosphere">
      <div className="auth-showcase"><NexusWordmark hero size={150}/><h2>Tek bir yapay zekâ platformu.<span>Sonsuz olasılık.</span></h2><p>Yapay zekâyla düşün, araştır, öğren ve üret. NEXUS çalışma alanına katıl.</p><div className="auth-showcase-links"><a href="/welcome"><Zap size={20}/> NEXUS’u keşfet</a><Link prefetch={false} href="/plans"><Layers size={20}/> Planlar</Link><Link prefetch={false} href="/help"><HelpCircle size={20}/> Yardım merkezi</Link></div></div>

      <section className="auth-card">
        <div className="auth-brand">
          <div className="auth-orb">
            <NexusLogo size={72} />
          </div>
          <h1>
            NEXUS<span>AI</span>
          </h1>
          <p>Düşün, öğren, üret.</p>
        </div>

        <div className="auth-heading">
          <div className="auth-kicker">Kişisel çalışma alanın</div>
          <h2>{mode === "login" ? "Tekrar hoş geldin." : "Yeni bir başlangıç."}</h2>
          <p>
            {mode === "login"
              ? "Fikirlerine kaldığın yerden devam etmek için giriş yap."
              : "Sorularını, notlarını ve projelerini tek bir yerde topla."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <label htmlFor="auth-email">E-POSTA ADRESİ</label>
          <div className="auth-input">
            <Mail size={17} />
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder="ornek@email.com"
              ref={emailInput}
              required
            />
          </div>

          <label htmlFor="auth-password">ŞİFRE</label>
          <div className="auth-input">
            <Lock size={17} />
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder={mode === "login" ? "Şifrenizi girin" : "En az 6 karakter"}
              ref={passwordInput}
              minLength={6}
              required
            />
          </div>

          {message && <div className="auth-message" role="status">{message}</div>}

          {mode === "login" && (
            <button type="button" className="auth-forgot" onClick={handleReset} disabled={!ready || busy}>
              Şifremi unuttum
            </button>
          )}
          <button type="submit" className="auth-submit" disabled={!ready || busy}>
            {busy ? "İŞLEM YAPILIYOR..." : mode === "login" ? "GİRİŞ YAP" : "HESAP OLUŞTUR"}
            <ArrowRight size={17} />
          </button>
        </form>

        <div className="auth-switch">
          {mode === "login" ? "Henüz hesabın yok mu?" : "Zaten hesabın var mı?"}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setMessage("");
            }}
          >
            {mode === "login" ? "Kayıt ol" : "Giriş yap"}
          </button>
        </div>

        <div className="auth-footer">
          <span /> Güvenli oturum açma
        </div>
        <a className="auth-home-link" href="/welcome">Tanıtım sitesine dön</a>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<NexusSplash />}>
      <LoginForm />
    </Suspense>
  );
}