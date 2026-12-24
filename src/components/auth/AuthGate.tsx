import React, { useState, useEffect, useMemo } from 'react';
import { Shield, Lock, Eye, EyeOff, AlertCircle, KeyRound, ArrowRight, CheckCircle2, Building2, Mail } from 'lucide-react';
import { Language } from '../../i18n/translations';
import { CountryFlagIcon, CountrySelect, GCC_ACTIVE_COUNTRIES } from '../country';
import { TemporaryDemoPersonaDirectory } from './TemporaryDemoPersonaDirectory';

export interface AuthSessionPayload {
  accessToken: string;
  refreshToken?: string;
  isDemoSession?: boolean;
  user: {
    id: string;
    email: string;
    fullName: string;
    tenantId: string;
    role: string;
    mfaEnabled?: boolean;
    permissions: string[];
  };
}

interface AuthGateProps {
  currentLang: Language;
  onToggleLang: () => void;
  onAuthenticated: (session: AuthSessionPayload) => void;
  onEnterRestrictedPreview: () => void;
  noticeMessage?: string | null;
}

interface AuthStatusMeta {
  bootstrapClaimed?: boolean;
  bootstrapEnabled?: boolean;
  persistenceEngine?: string;
  jwtAlgorithm?: string;
  demoLoginEnabled?: boolean;
  demoAccountRole?: string;
  demoAccountLabel?: string;
}

const CLIENT_DEMO_DISABLED = import.meta.env.VITE_DISABLE_DEMO_LOGIN === 'true';

export const AuthGate: React.FC<AuthGateProps> = ({
  currentLang,
  onToggleLang,
  onAuthenticated,
  onEnterRestrictedPreview,
  noticeMessage,
}) => {
  const isArabic = currentLang === 'ar';
  const [statusMeta, setStatusMeta] = useState<AuthStatusMeta | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [showMfa, setShowMfa] = useState(false);

  const [bootstrapSecret, setBootstrapSecret] = useState('');
  const [bootstrapPassword, setBootstrapPassword] = useState('');
  const [showBootstrap, setShowBootstrap] = useState(false);

  const [showRegister, setShowRegister] = useState(false);
  const [regTenantCode, setRegTenantCode] = useState('');
  const [regTenantName, setRegTenantName] = useState('');
  const [regModel, setRegModel] = useState<'SELF_SERVICE_CORPORATE' | 'CONSULTANCY'>('SELF_SERVICE_CORPORATE');
  const [regCountry, setRegCountry] = useState('AE');
  const [regAdminName, setRegAdminName] = useState('');
  const [regAdminEmail, setRegAdminEmail] = useState('');
  const [regAdminPassword, setRegAdminPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [showReset, setShowReset] = useState(false);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(noticeMessage || null);

  const evaluatePasswordPolicy = (pw: string) => ({
    length: pw.length >= 12 && pw.length <= 128,
    lower: /[a-z]/.test(pw),
    upper: /[A-Z]/.test(pw),
    digit: /\d/.test(pw),
    special: /[^A-Za-z0-9]/.test(pw),
  });

  const regPolicy = useMemo(() => evaluatePasswordPolicy(regAdminPassword), [regAdminPassword]);
  const resetPolicy = useMemo(() => evaluatePasswordPolicy(resetNewPassword), [resetNewPassword]);
  const isPolicyValid = (p: ReturnType<typeof evaluatePasswordPolicy>) =>
    p.length && p.lower && p.upper && p.digit && p.special;

  const switchAuthView = (view: 'login' | 'register' | 'bootstrap' | 'reset') => {
    setShowRegister(view === 'register');
    setShowBootstrap(view === 'bootstrap');
    setShowReset(view === 'reset');
    setError(null);
    setNotice(null);
    if (view !== 'login') {
      setShowMfa(false);
      setMfaCode('');
    }
    if (view === 'reset') {
      setResetStep('request');
      setResetEmail((prev) => prev || email.trim());
    }
  };

  useEffect(() => {
    if (noticeMessage) {
      setNotice(noticeMessage);
    }
  }, [noticeMessage]);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/e2e/auth/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!active || !body?.data) return;
        setStatusMeta(body.data);
        if (body.data.bootstrapEnabled && !body.data.bootstrapClaimed) {
          setShowBootstrap(true);
        }
      })
      .catch(() => {
        if (active) setStatusMeta(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/e2e/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          ...(mfaCode.trim() ? { mfaCode: mfaCode.trim() } : {}),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        if (body?.error?.code === 'MFA_REQUIRED' || body?.data?.requiresMfa) {
          setShowMfa(true);
          setError(isArabic ? 'رمز التحقق الثنائي مطلوب.' : 'Enter your 6-digit authenticator MFA code.');
        } else {
          setError(body?.error?.message || (isArabic ? 'فشل تسجيل الدخول.' : 'Invalid email or password.'));
        }
        return;
      }
      if (body?.data?.requiresMfaEnrollment) {
        setError(
          isArabic
            ? 'يتطلب هذا الحساب تفعيل التحقق الثنائي أولاً عبر مسؤول النظام.'
            : 'This account requires MFA enrollment before sign-in.'
        );
        return;
      }
      const token = body?.data?.accessToken;
      const refreshToken = body?.data?.refreshToken;
      const user = body?.data?.user;
      if (!token || !user) {
        setError(isArabic ? 'استجابة مصادقة غير صالحة.' : 'Unexpected authentication response.');
        return;
      }
      onAuthenticated({ accessToken: token, refreshToken, user });
    } catch {
      setError(isArabic ? 'تعذر الاتصال بخادم المصادقة.' : 'Unable to reach authentication server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoLogin = async (demoAccountId?: string) => {
    setError(null);
    setNotice(null);
    setIsLoading(true);
    setActiveDemoId(demoAccountId || null);
    try {
      const res = await fetch('/api/v1/e2e/auth/demo-login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        ...(demoAccountId ? { body: JSON.stringify({ demoAccountId }) } : {}),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          body?.error?.message ||
            (isArabic ? 'الدخول التجريبي غير متاح حالياً.' : 'Demo login is currently unavailable.')
        );
        if (body?.error?.code === 'DEMO_LOGIN_DISABLED') {
          setStatusMeta((prev) => ({ ...prev, demoLoginEnabled: false }));
        }
        return;
      }
      const token = body?.data?.accessToken;
      const refreshToken = body?.data?.refreshToken;
      const user = body?.data?.user;
      if (!token || !user) {
        setError(isArabic ? 'استجابة مصادقة غير صالحة.' : 'Unexpected demo authentication response.');
        return;
      }
      onAuthenticated({
        accessToken: token,
        refreshToken,
        isDemoSession: true,
        user,
      });
    } catch {
      setError(isArabic ? 'تعذر الاتصال بخادم المصادقة.' : 'Unable to reach authentication server.');
    } finally {
      setIsLoading(false);
      setActiveDemoId(null);
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/e2e/auth/bootstrap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-bootstrap-secret': bootstrapSecret.trim(),
        },
        body: JSON.stringify({ password: bootstrapPassword }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || (isArabic ? 'تعذر إكمال التهيئة.' : 'Bootstrap initialization failed.'));
        return;
      }
      setNotice(
        isArabic
          ? 'تمت تهيئة مساحة العمل بنجاح. يمكنك الآن تسجيل الدخول.'
          : 'Workspace initialized successfully. Please sign in below.'
      );
      setShowBootstrap(false);
      setStatusMeta((prev) => ({ ...prev, bootstrapClaimed: true }));
      setBootstrapSecret('');
      setBootstrapPassword('');
    } catch {
      setError(isArabic ? 'تعذر الاتصال بالخادم.' : 'Unable to reach server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegisterOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!isPolicyValid(regPolicy)) {
      setError(
        isArabic
          ? 'يجب أن تتكون كلمة المرور من ١٢ إلى ١٢٨ حرفاً وتشمل حرفاً صغيراً وكبيراً ورقماً ورمزاً خاصاً.'
          : 'Password must be 12–128 characters and include lowercase, uppercase, a digit, and a special character.'
      );
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/e2e/organizations/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantCode: regTenantCode.trim().toUpperCase(),
          tenantName: regTenantName.trim(),
          operatingModel: regModel,
          primaryCountry: regCountry,
          adminName: regAdminName.trim(),
          adminEmail: regAdminEmail.trim().toLowerCase(),
          adminPassword: regAdminPassword,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          body?.error?.message ||
            (isArabic ? 'تعذر إنشاء المؤسسة.' : 'Organization registration failed.')
        );
        return;
      }
      setEmail(regAdminEmail.trim().toLowerCase());
      setPassword('');
      setShowRegister(false);
      setRegTenantCode('');
      setRegTenantName('');
      setRegAdminName('');
      setRegAdminPassword('');
      setNotice(
        isArabic
          ? `تم إنشاء المؤسسة (${body?.data?.tenant?.tenantCode || ''}) بنجاح. يرجى تسجيل الدخول باستخدام بريد المسؤول.`
          : `Organization ${body?.data?.tenant?.tenantCode || ''} created. Sign in below with your administrator password.`
      );
    } catch {
      setError(isArabic ? 'تعذر الاتصال بالخادم.' : 'Unable to reach server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const trimmed = resetEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setError(isArabic ? 'يرجى إدخال بريد إلكتروني صالح.' : 'Please enter a valid email address.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/e2e/auth/password-reset/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || (isArabic ? 'تعذر إرسال طلب إعادة التعيين.' : 'Unable to process password reset request.'));
        return;
      }
      setNotice(
        isArabic
          ? 'إذا كان هناك حساب نشط مطابق لهذا البريد، فقد تم جدولة تعليمات إعادة التعيين (صالحة لمدة ١٥ دقيقة).'
          : 'If an active account matches that email, a single-use reset instruction has been queued (valid for 15 minutes).'
      );
      setResetStep('confirm');
    } catch {
      setError(isArabic ? 'تعذر الاتصال بالخادم.' : 'Unable to reach server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!resetToken.trim()) {
      setError(isArabic ? 'يرجى إدخال رمز إعادة التعيين.' : 'Reset token is required.');
      return;
    }
    if (!isPolicyValid(resetPolicy)) {
      setError(
        isArabic
          ? 'يجب أن تتكون كلمة المرور الجديدة من ١٢ إلى ١٢٨ حرفاً وتشمل حرفاً صغيراً وكبيراً ورقماً ورمزاً خاصاً.'
          : 'New password must be 12–128 characters and include lowercase, uppercase, a digit, and a special character.'
      );
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/e2e/auth/password-reset/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: resetToken.trim(),
          newPassword: resetNewPassword,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || (isArabic ? 'رمز إعادة التعيين غير صالح أو منتهي الصلاحية.' : 'Password reset token is invalid or expired.'));
        return;
      }
      setEmail(resetEmail.trim().toLowerCase());
      setPassword('');
      setResetToken('');
      setResetNewPassword('');
      setShowReset(false);
      setNotice(
        isArabic
          ? 'تم تحديث كلمة المرور بنجاح وإلغاء جميع الجلسات السابقة. يرجى تسجيل الدخول.'
          : 'Password updated and all prior sessions revoked. Please sign in.'
      );
    } catch {
      setError(isArabic ? 'تعذر الاتصال بالخادم.' : 'Unable to reach server.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row bg-[var(--color-background)]"
    >
      {/* Brand Panel (harmonized with --sidebar-bg: #122338 light / #08121E dark) */}
      <div className="relative lg:w-[44%] lg:h-full bg-[var(--sidebar-bg)] text-white px-7 py-6 lg:px-10 lg:py-7 flex flex-col justify-between overflow-hidden">
        <div className="relative z-10 shrink-0 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0" aria-hidden="true">
              <polygon points="20,2 38,20 20,38 2,20" fill="none" stroke="var(--brand-gold-light)" strokeWidth="1.8" />
              <polygon points="20,8 32,20 20,32 8,20" fill="none" stroke="var(--brand-gold-light)" strokeWidth="1.3" opacity="0.85" />
              <line x1="20" y1="2" x2="20" y2="38" stroke="var(--brand-gold-light)" strokeWidth="1" opacity="0.65" />
              <line x1="2" y1="20" x2="38" y2="20" stroke="var(--brand-gold-light)" strokeWidth="1" opacity="0.65" />
              <polygon points="20,14 26,20 20,26 14,20" fill="var(--brand-gold)" opacity="0.95" />
            </svg>
            <div className="leading-tight">
              <div className="font-display text-[14px] font-bold tracking-tight text-white">
                {isArabic ? 'منصة ذكاء الأعمال' : 'GCC Business'}
              </div>
              <div className="font-display text-[12px] font-medium text-[var(--sidebar-text)]">
                {isArabic ? 'والامتثال الضريبي الخليجي' : 'Tax & Compliance'}
              </div>
              <div className="font-display text-[11px] text-[var(--sidebar-text-muted)]">
                {isArabic ? 'الذكية والمؤسسية' : 'Intelligence Platform'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            aria-label={isArabic ? 'Switch language to English' : 'التبديل إلى اللغة العربية'}
            className="px-3 py-1.5 rounded-lg border border-white/20 text-xs font-medium text-white/90 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-gold-light)] transition-colors cursor-pointer"
          >
            {isArabic ? 'EN' : 'العربية'}
          </button>
        </div>

        <div className="relative z-10 shrink-0 mt-5 lg:mt-6 space-y-3 max-w-md">
          <h1 className="font-display text-2xl lg:text-[32px] font-bold leading-[1.15] text-white">
            {isArabic
              ? 'مركز القيادة المالية والضريبية لدول الخليج'
              : 'Finance & Tax Command Center'}
          </h1>
          <p className="text-[13px] text-[var(--sidebar-text)]/85 leading-relaxed">
            {isArabic
              ? 'رؤى فورية. امتثال متكامل. ثقة أكبر. وصول محمي بمصادقة RS256 وعزل صارم للمستأجرين وسلسلة تدقيق غير قابلة للتعديل.'
              : 'Real-time insights. Complete compliance. Greater confidence. Protected by RS256 authentication, tenant isolation, and an immutable audit chain.'}
          </p>

          <div className="grid grid-cols-1 gap-2 pt-1 text-xs text-[var(--sidebar-text)]">
            <div className="flex items-center gap-2.5">
              <Shield className="w-3.5 h-3.5 text-[var(--brand-gold-light)] shrink-0" aria-hidden="true" />
              <span>{isArabic ? 'حظر كامل للوصول الإداري غير المصرح به' : 'Default-deny RBAC with zero implicit admin access'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Lock className="w-3.5 h-3.5 text-[var(--brand-gold-light)] shrink-0" aria-hidden="true" />
              <span>{isArabic ? 'تخزين رمز الجلسة في الذاكرة فقط' : 'In-memory RS256 session tokens with server revocation'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--brand-gold-light)] shrink-0" aria-hidden="true" />
              <span>{isArabic ? '٦ ولايات قضائية خليجية بدقة عشرية معتمدة' : '6 GCC jurisdictions with deterministic tax rule packs'}</span>
            </div>
          </div>
        </div>

        {/* Wide panoramic golden GCC skyline exclusively for landing/sign-in page */}
        <div
          className="flex-1 min-h-0 flex items-end justify-center -mx-7 lg:-mx-10 mt-3 pointer-events-none select-none"
          aria-hidden="true"
        >
          <img
            src="/assets/gcc-skyline-landing.png"
            alt=""
            className="w-full h-full max-h-[255px] object-contain object-bottom block mix-blend-lighten"
            style={{
              WebkitMaskImage:
                'radial-gradient(ellipse 96% 92% at 50% 62%, #000 58%, rgba(0,0,0,0.72) 78%, transparent 99%)',
              maskImage:
                'radial-gradient(ellipse 96% 92% at 50% 62%, #000 58%, rgba(0,0,0,0.72) 78%, transparent 99%)',
            }}
          />
        </div>

        <div className="relative z-10 shrink-0 text-[11px] text-[var(--sidebar-text-muted)] flex flex-wrap items-center justify-between gap-2 pt-1.5">
          <span>
            {statusMeta?.jwtAlgorithm ? `Auth: ${statusMeta.jwtAlgorithm}` : 'Auth: RS256 Server-Verified'}
          </span>
          <div
            className="flex flex-wrap items-center gap-2"
            aria-label={isArabic ? 'الولايات القضائية الخليجية المفعّلة' : 'Enabled GCC jurisdictions'}
          >
            {GCC_ACTIVE_COUNTRIES.map((country) => (
              <span
                key={country.code}
                title={`${country.code} – ${isArabic ? country.nameAr : country.nameEn} (${country.currency})`}
                className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[var(--sidebar-text)]"
              >
                <CountryFlagIcon code={country.code} size="xs" decorative />
                <span>{country.code}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Sign-In Form Panel */}
      <div className="flex-1 lg:h-full lg:overflow-y-auto flex flex-col items-center justify-start px-5 py-6 sm:px-8 lg:py-7 gap-4">
        <div className="w-full max-w-md space-y-4 shrink-0">
          <div className="space-y-1">
            <h2 className="font-display text-[22px] font-bold text-[var(--color-text-primary)]">
              {showBootstrap
                ? isArabic
                  ? 'تهيئة مساحة العمل لأول مرة'
                  : 'Initialize Workspace'
                : showRegister
                ? isArabic
                  ? 'تسجيل مؤسسة جديدة'
                  : 'Register New Organization'
                : showReset
                ? isArabic
                  ? 'إعادة تعيين كلمة المرور'
                  : 'Reset Password'
                : isArabic
                ? 'تسجيل الدخول الآمن'
                : 'Sign in to your workspace'}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              {showBootstrap
                ? isArabic
                  ? 'أدخل مفتاح التهيئة المعتمد من الخادم وكلمة مرور قوية.'
                  : 'Provide the server-configured bootstrap secret and a strong password.'
                : showRegister
                ? isArabic
                  ? 'أنشئ مساحة عمل مستقلة لمستأجر جديد مع حساب مسؤول المؤسسة.'
                  : 'Provision an isolated tenant workspace with a dedicated company administrator account.'
                : showReset
                ? isArabic
                  ? resetStep === 'request'
                    ? 'أدخل بريدك الإلكتروني لإرسال تعليمات إعادة تعيين كلمة المرور لمرة واحدة.'
                    : 'أدخل رمز إعادة التعيين وكلمة المرور الجديدة المستوفية لسياسة الأمان.'
                  : resetStep === 'request'
                  ? 'Enter your email address to queue a single-use password reset instruction.'
                  : 'Enter your single-use reset token and a new policy-compliant password.'
                : isArabic
                ? 'استخدم بيانات حساب المؤسسة للوصول إلى الوحدات المحمية.'
                : 'Enter your enterprise credentials to access protected modules.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-xs text-[var(--status-critical-fg)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-xs text-[var(--status-success-fg)]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 shadow-[var(--shadow-standard)] space-y-4">
            {showBootstrap ? (
              <form onSubmit={handleBootstrap} aria-busy={isLoading} className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="bootstrap-secret" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    {isArabic ? 'مفتاح التهيئة (BOOTSTRAP_SECRET)' : 'Bootstrap Secret'}
                  </label>
                  <input
                    id="bootstrap-secret"
                    type="password"
                    required
                    value={bootstrapSecret}
                    onChange={(e) => setBootstrapSecret(e.target.value)}
                    placeholder={isArabic ? '١٦ حرفاً على الأقل' : 'Minimum 16 characters'}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="bootstrap-password" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    {isArabic ? 'كلمة مرور الحسابات الأولية' : 'Initial Account Password'}
                  </label>
                  <input
                    id="bootstrap-password"
                    type="password"
                    required
                    minLength={12}
                    value={bootstrapPassword}
                    onChange={(e) => setBootstrapPassword(e.target.value)}
                    placeholder={isArabic ? '١٢ حرفاً على الأقل' : 'Minimum 12 characters'}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-10 rounded-lg bg-[var(--brand-gold)] hover:bg-[var(--brand-gold-hover)] dark:hover:opacity-90 disabled:opacity-60 text-white dark:text-[var(--on-warning)] text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{isLoading ? (isArabic ? 'جاري التهيئة...' : 'Initializing...') : isArabic ? 'إكمال التهيئة' : 'Claim & Initialize'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchAuthView('login')}
                  className="w-full py-1 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] rounded-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  {isArabic ? 'العودة لتسجيل الدخول' : 'Back to sign in'}
                </button>
              </form>
            ) : showReset ? (
              resetStep === 'request' ? (
                <form onSubmit={handlePasswordResetRequest} aria-busy={isLoading} className="space-y-3" data-testid="password-reset-request-form">
                  <div className="space-y-1.5">
                    <label htmlFor="reset-email" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'البريد الإلكتروني للحساب' : 'Account Email'}
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-10 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-[var(--primary-foreground)] text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <Mail className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {isLoading
                        ? isArabic ? 'جاري الإرسال...' : 'Submitting...'
                        : isArabic ? 'طلب رمز إعادة التعيين' : 'Request Reset Instruction'}
                    </span>
                  </button>
                  <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => { setError(null); setResetStep('confirm'); }}
                      className="text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)] hover:underline rounded cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      {isArabic ? 'لدي رمز إعادة تعيين' : 'I have a reset token'}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchAuthView('login')}
                      className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] rounded cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      {isArabic ? 'العودة للدخول' : 'Back to sign in'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handlePasswordResetConfirm} aria-busy={isLoading} className="space-y-3" data-testid="password-reset-confirm-form">
                  <div className="space-y-1.5">
                    <label htmlFor="reset-token" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'رمز إعادة التعيين لمرة واحدة' : 'Single-Use Reset Token'}
                    </label>
                    <input
                      id="reset-token"
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder={isArabic ? 'الصق رمز إعادة التعيين' : 'Paste reset token'}
                      className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm font-mono text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="reset-new-password" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'كلمة المرور الجديدة' : 'New Password'}
                    </label>
                    <div className="relative">
                      <input
                        id="reset-new-password"
                        type={showResetPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={12}
                        maxLength={128}
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        placeholder={isArabic ? '١٢ حرفاً على الأقل' : 'Minimum 12 characters'}
                        className="w-full h-10 ps-3 pe-10 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPassword((v) => !v)}
                        aria-label={showResetPassword ? (isArabic ? 'إخفاء كلمة المرور' : 'Hide password') : (isArabic ? 'إظهار كلمة المرور' : 'Show password')}
                        aria-pressed={showResetPassword}
                        className="absolute inset-y-0 end-0 px-3 flex items-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-e-lg"
                      >
                        {showResetPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]" aria-live="polite">
                    {[
                      { ok: resetPolicy.length, en: '12–128 characters', ar: '١٢–١٢٨ حرفاً' },
                      { ok: resetPolicy.upper, en: 'Uppercase letter', ar: 'حرف كبير' },
                      { ok: resetPolicy.lower, en: 'Lowercase letter', ar: 'حرف صغير' },
                      { ok: resetPolicy.digit, en: 'Number (0–9)', ar: 'رقم (٠–٩)' },
                      { ok: resetPolicy.special, en: 'Special character', ar: 'رمز خاص' },
                    ].map((rule) => (
                      <div key={rule.en} className={`flex items-center gap-1 ${rule.ok ? 'text-[var(--status-success-fg)]' : 'text-[var(--color-text-muted)]'}`}>
                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{isArabic ? rule.ar : rule.en}</span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-10 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-[var(--primary-foreground)] text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>{isLoading ? (isArabic ? 'جاري التحديث...' : 'Updating...') : isArabic ? 'تحديث كلمة المرور' : 'Update Password'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchAuthView('login')}
                    className="w-full py-1 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] rounded-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    {isArabic ? 'العودة لتسجيل الدخول' : 'Back to sign in'}
                  </button>
                </form>
              )
            ) : showRegister ? (
              <form onSubmit={handleRegisterOrg} aria-busy={isLoading} className="space-y-3" data-testid="org-register-form">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="reg-tenant-code" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'رمز المؤسسة' : 'Organization Code'}
                    </label>
                    <input
                      id="reg-tenant-code"
                      type="text"
                      required
                      minLength={3}
                      maxLength={40}
                      value={regTenantCode}
                      onChange={(e) => setRegTenantCode(e.target.value.toUpperCase())}
                      placeholder="ACME-GCC"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm font-mono text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="reg-country" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'الدولة الأساسية' : 'Primary Jurisdiction'}
                    </label>
                    <CountrySelect
                      id="reg-country"
                      value={regCountry}
                      onChange={(code) => setRegCountry(code)}
                      currentLang={currentLang}
                      labelFormat="code-name-currency"
                      align="end"
                      ariaLabel={isArabic ? 'الدولة الأساسية' : 'Primary Jurisdiction'}
                      buttonClassName="border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text-primary)]"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label htmlFor="reg-tenant-name" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    {isArabic ? 'اسم المؤسسة' : 'Organization Name'}
                  </label>
                  <input
                    id="reg-tenant-name"
                    type="text"
                    required
                    minLength={2}
                    value={regTenantName}
                    onChange={(e) => setRegTenantName(e.target.value)}
                    placeholder={isArabic ? 'مجموعة النور الصناعية' : 'Al Noor Industrial Holdings'}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="reg-model" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    {isArabic ? 'نموذج التشغيل' : 'Operating Model'}
                  </label>
                  <select
                    id="reg-model"
                    value={regModel}
                    onChange={(e) =>
                      setRegModel(e.target.value as 'SELF_SERVICE_CORPORATE' | 'CONSULTANCY')
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                  >
                    <option value="SELF_SERVICE_CORPORATE">
                      {isArabic ? 'شركة ذاتية الخدمة (إدارة داخلية)' : 'Self-Service Corporate'}
                    </option>
                    <option value="CONSULTANCY">
                      {isArabic ? 'مكتب استشارات ضريبية ومحاسبية' : 'Tax & Accounting Consultancy'}
                    </option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="reg-admin-name" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'اسم المسؤول' : 'Admin Full Name'}
                    </label>
                    <input
                      id="reg-admin-name"
                      type="text"
                      required
                      minLength={2}
                      value={regAdminName}
                      onChange={(e) => setRegAdminName(e.target.value)}
                      placeholder={isArabic ? 'أمينة المنصوري' : 'Amina Al Mansoori'}
                      className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="reg-admin-email" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'بريد المسؤول' : 'Admin Email'}
                    </label>
                    <input
                      id="reg-admin-email"
                      type="email"
                      required
                      value={regAdminEmail}
                      onChange={(e) => setRegAdminEmail(e.target.value)}
                      placeholder="admin@company.ae"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="reg-admin-password" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    {isArabic ? 'كلمة مرور المسؤول (١٢ حرفاً على الأقل)' : 'Admin Password (min 12 chars)'}
                  </label>
                  <div className="relative">
                    <input
                      id="reg-admin-password"
                      type={showRegPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={12}
                      maxLength={128}
                      value={regAdminPassword}
                      onChange={(e) => setRegAdminPassword(e.target.value)}
                      placeholder={isArabic ? '١٢ حرفاً على الأقل' : 'Minimum 12 characters'}
                      className="w-full h-10 ps-3 pe-10 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((v) => !v)}
                      aria-label={showRegPassword ? (isArabic ? 'إخفاء كلمة المرور' : 'Hide password') : (isArabic ? 'إظهار كلمة المرور' : 'Show password')}
                      aria-pressed={showRegPassword}
                      className="absolute inset-y-0 end-0 px-3 flex items-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-e-lg"
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px] pt-0.5" aria-live="polite">
                    {[
                      { ok: regPolicy.length, en: '12–128 characters', ar: '١٢–١٢٨ حرفاً' },
                      { ok: regPolicy.upper, en: 'Uppercase letter', ar: 'حرف كبير' },
                      { ok: regPolicy.lower, en: 'Lowercase letter', ar: 'حرف صغير' },
                      { ok: regPolicy.digit, en: 'Number (0–9)', ar: 'رقم (٠–٩)' },
                      { ok: regPolicy.special, en: 'Special character', ar: 'رمز خاص' },
                    ].map((rule) => (
                      <div key={rule.en} className={`flex items-center gap-1 ${rule.ok ? 'text-[var(--status-success-fg)]' : 'text-[var(--color-text-muted)]'}`}>
                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{isArabic ? rule.ar : rule.en}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-10 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-[var(--primary-foreground)] text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <Building2 className="w-4 h-4 text-[var(--brand-gold-light)] dark:text-[var(--primary-foreground)]" aria-hidden="true" />
                  <span>
                    {isLoading
                      ? isArabic
                        ? 'جاري إنشاء المؤسسة...'
                        : 'Creating Organization...'
                      : isArabic
                      ? 'إنشاء مساحة العمل'
                      : 'Create Organization Workspace'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => switchAuthView('login')}
                  className="w-full py-1 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] rounded-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  {isArabic ? 'العودة لتسجيل الدخول' : 'Back to sign in'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} aria-busy={isLoading} className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    {isArabic ? 'البريد الإلكتروني الوظيفي' : 'Work Email'}
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (showMfa) {
                        setShowMfa(false);
                        setMfaCode('');
                      }
                    }}
                    placeholder="name@company.com"
                    className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'كلمة المرور' : 'Password'}
                    </label>
                    <button
                      type="button"
                      onClick={() => switchAuthView('reset')}
                      className="text-[11px] font-medium text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)] hover:underline rounded cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      {isArabic ? 'نسيت كلمة المرور؟' : 'Forgot password?'}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isArabic ? 'أدخل كلمة المرور' : 'Enter password'}
                      className="w-full h-10 ps-3 pe-10 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? (isArabic ? 'إخفاء كلمة المرور' : 'Hide password') : (isArabic ? 'إظهار كلمة المرور' : 'Show password')}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 end-0 px-3 flex items-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-e-lg"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                {showMfa && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-mfa" className="block text-xs font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'رمز التحقق الثنائي (MFA)' : 'Authenticator Code (MFA)'}
                    </label>
                    <input
                      id="auth-mfa"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus
                      maxLength={6}
                      pattern="[0-9]{6}"
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm font-mono tracking-widest text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-10 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-[var(--primary-foreground)] text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <span>{isLoading ? (isArabic ? 'جاري التحقق...' : 'Signing in...') : isArabic ? 'تسجيل الدخول' : 'Sign In'}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => switchAuthView('register')}
                  className="w-full h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text-primary)] text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <Building2 className="w-3.5 h-3.5 text-[var(--brand-gold)]" aria-hidden="true" />
                  <span>{isArabic ? 'تسجيل مؤسسة جديدة (مستأجر مستقل)' : 'Register New Organization'}</span>
                </button>
              </form>
            )}

            <div className="relative flex items-center py-0.5">
              <div className="flex-1 border-t border-[var(--color-border)]" />
              <span className="px-3 text-[11px] text-[var(--color-text-muted)]">
                {isArabic ? 'أو' : 'or'}
              </span>
              <div className="flex-1 border-t border-[var(--color-border)]" />
            </div>

            <button
              type="button"
              onClick={onEnterRestrictedPreview}
              className="w-full h-10 px-4 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] hover:bg-[var(--surface-muted)] text-[var(--color-text-primary)] text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Eye className="w-4 h-4 text-[var(--brand-gold)]" aria-hidden="true" />
              <span>
                {isArabic
                  ? 'معاينة محدودة للعرض (قراءة فقط · بدون صلاحيات إدارية)'
                  : 'Enter Restricted Read-Only Preview (Non-Privileged)'}
              </span>
            </button>

            <p className="text-[11px] leading-relaxed text-[var(--color-text-muted)] text-center">
              {isArabic
                ? 'وضع المعاينة لا يمنح صلاحيات المشرف العام أو الموافقات أو الوصول إلى إعدادات الأمان.'
                : 'Preview mode enforces least-privilege read-only scope. Privileged approvals, admin settings, and tenant mutations require verified sign-in.'}
            </p>
          </div>

          {statusMeta?.bootstrapEnabled && !statusMeta?.bootstrapClaimed && !showBootstrap && (
            <button
              type="button"
              onClick={() => switchAuthView('bootstrap')}
              className="w-full py-1 text-center text-xs font-medium text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)] hover:underline rounded-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              {isArabic ? 'تهيئة مساحة العمل لأول مرة' : 'First-run workspace initialization'}
            </button>
          )}
        </div>

        {/* Temporary Demo Persona Directory placed below the login form */}
        {!CLIENT_DEMO_DISABLED && statusMeta?.demoLoginEnabled && (
          <div className="w-full max-w-[780px]">
            <TemporaryDemoPersonaDirectory
              currentLang={currentLang}
              isLoading={isLoading}
              activeDemoId={activeDemoId}
              onSelectPersona={(id) => void handleDemoLogin(id)}
            />
          </div>
        )}
      </div>
    </div>
  );
};
