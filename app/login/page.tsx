"use client";
import {checkNewPassword} from "../../lib/core/new-password";
import {useInterfaceLanguage,LanguageSwitch} from "../../components/InterfaceLanguage";


import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "../../utils/supabase/client";
// Public and authentication routes cross fresh document CSP nonce boundaries.
import { NexusLogo, NexusSplash, NexusWordmark } from "../../components/NexusBrand";
import { safeInternalPath } from "../../lib/core/navigation";
import {GoldThreads} from "../../components/GoldThreads";
import { Eye, EyeOff, Mail, Lock, ArrowRight, Zap, Layers, HelpCircle } from "lucide-react";

function getSiteUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (configuredUrl) return configuredUrl;
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

function LoginForm() {
 const {t,language}=useInterfaceLanguage();
 const [revealed,setRevealed]=useState(false);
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
        await checkNewPassword(password);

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
      <div className="auth-showcase"><div className="auth-ribbon"><GoldThreads/><NexusWordmark hero size={150}/></div><h2>{t("Tek bir yapay zekâ platformu.")}<span>{t("Sonsuz olasılık.")}</span></h2><p>{t("Yapay zekâyla düşün, araştır, öğren ve üret. NEXUS çalışma alanına katıl.")}</p><div className="auth-showcase-links"><a href="/welcome"><Zap size={20}/> {t("NEXUS’u keşfet")}</a><a href="/plans"><Layers size={20}/> {t("Planlar")}</a><a href="/help"><HelpCircle size={20}/> {t("Yardım merkezi")}</a></div></div>

      <section className="auth-card"><LanguageSwitch/>
        <div className="auth-brand">
          <div className="auth-orb">
            <NexusLogo size={72} />
          </div>
          <h1>
            NEXUS<span>AI</span>
          </h1>
          <p>{t("Düşün, öğren, üret.")}</p>
        </div>

        <div className="auth-heading">
          <div className="auth-kicker">{t("Kişisel çalışma alanın")}</div>
          <h2>{mode === "login" ? t("Tekrar hoş geldin.") : t("Yeni bir başlangıç.")}</h2>
          <p>
            {mode === "login"
              ? t("Fikirlerine kaldığın yerden devam etmek için giriş yap.")
              : t("Sorularını, notlarını ve projelerini tek bir yerde topla.")}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <label htmlFor="auth-email">{t("E-POSTA ADRESİ")}</label>
          <div className="auth-input">
            <Mail size={17} />
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder={t("ornek@email.com")}
              ref={emailInput}
              required
            />
          </div>

          <label htmlFor="auth-password">{t("ŞİFRE")}</label>
          <div className="auth-input">
            <Lock size={17} />
            <input
              id="auth-password"
              type={revealed?"text":"password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder={mode === "login" ? t("Şifrenizi girin") : t("En az 8 karakter")}
              ref={passwordInput}
              minLength={mode==="login"?6:8}
              required
            />
            <button type="button" className="password-toggle" aria-controls="auth-password"
              aria-label={language==="en"?(revealed?"Hide password":"Show password"):(revealed?"Şifreyi gizle":"Şifreyi göster")}
              onClick={()=>setRevealed(value=>!value)}>
              {revealed?<EyeOff size={18}/>:<Eye size={18}/>}
            </button>
          </div>

          {message && <div className="auth-message" role="status">{t(message)}</div>}

          {mode === "login" && (
            <button type="button" className="auth-forgot" onClick={handleReset} disabled={!ready || busy}>
              {t("Şifremi unuttum")}
            </button>
          )}
          <button type="submit" className="auth-submit" disabled={!ready || busy}>
            {busy ? t("İŞLEM YAPILIYOR...") : mode === "login" ? t("GİRİŞ YAP") : t("HESAP OLUŞTUR")}
            <ArrowRight size={17} />
          </button>
        </form>

        <div className="auth-switch">
          {mode === "login" ? t("Henüz hesabın yok mu?") : t("Zaten hesabın var mı?")}
          <button
            type="button"
            onClick={() => {
              setRevealed(false);
              setMode(mode === "login" ? "register" : "login");
              setMessage("");
            }}
          >
            {mode === "login" ? t("Kayıt ol") : t("Giriş yap")}
          </button>
        </div>

        <div className="auth-footer">
          <span /> {t("Güvenli oturum açma")}
        </div>
        <a className="auth-home-link" href="/welcome">{t("Tanıtım sitesine dön")}</a>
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