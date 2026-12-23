import React, { useState, useEffect } from 'react';
import { Shield, Lock, Eye, AlertCircle, KeyRound, ArrowRight, CheckCircle2, PlayCircle, Building2 } from 'lucide-react';
import { Language } from '../../i18n/translations';
import { CountryFlagIcon, GCC_ACTIVE_COUNTRIES } from '../country';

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
    permissions: string[];
  };
}

interface AuthGateProps {
  currentLang: Language;
  onToggleLang: () => void;
  onAuthenticated: (session: AuthSessionPayload) => void;
  onEnterRestrictedPreview: () => void;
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
}) => {
  const isArabic = currentLang === 'ar';
  const [statusMeta, setStatusMeta] = useState<AuthStatusMeta | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  const handleDemoLogin = async () => {
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/e2e/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row bg-[#F8F6F1]"
    >
      {/* Brand Panel (Navy #10233F + Gold #B8862B) */}
      <div className="relative lg:w-[44%] lg:h-full bg-[#10233F] text-white px-7 py-6 lg:px-10 lg:py-7 flex flex-col justify-between overflow-hidden">
        <div className="relative z-10 shrink-0 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0" aria-hidden="true">
              <polygon points="20,2 38,20 20,38 2,20" fill="none" stroke="#C5963A" strokeWidth="1.8" />
              <polygon points="20,8 32,20 20,32 8,20" fill="none" stroke="#C5963A" strokeWidth="1.3" opacity="0.85" />
              <line x1="20" y1="2" x2="20" y2="38" stroke="#C5963A" strokeWidth="1" opacity="0.65" />
              <line x1="2" y1="20" x2="38" y2="20" stroke="#C5963A" strokeWidth="1" opacity="0.65" />
              <polygon points="20,14 26,20 20,26 14,20" fill="#B8862B" opacity="0.9" />
            </svg>
            <div className="leading-tight">
              <div className="font-display text-[14px] font-bold tracking-tight text-white">
                {isArabic ? 'منصة ذكاء الأعمال' : 'GCC Business'}
              </div>
              <div className="font-display text-[12px] font-medium text-[#E5EBF3]">
                {isArabic ? 'والامتثال الضريبي الخليجي' : 'Tax & Compliance'}
              </div>
              <div className="font-display text-[11px] text-[#9FB2CA]">
                {isArabic ? 'الذكية والمؤسسية' : 'Intelligence Platform'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="px-3 py-1.5 rounded-lg border border-white/20 text-xs font-medium text-white/90 hover:bg-white/10 transition-colors cursor-pointer"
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
          <p className="text-[13px] text-[#B7C6DA] leading-relaxed">
            {isArabic
              ? 'رؤى فورية. امتثال متكامل. ثقة أكبر. وصول محمي بمصادقة RS256 وعزل صارم للمستأجرين وسلسلة تدقيق غير قابلة للتعديل.'
              : 'Real-time insights. Complete compliance. Greater confidence. Protected by RS256 authentication, tenant isolation, and an immutable audit chain.'}
          </p>

          <div className="grid grid-cols-1 gap-2 pt-1 text-xs text-[#D6E0EC]">
            <div className="flex items-center gap-2.5">
              <Shield className="w-3.5 h-3.5 text-[#C5963A] shrink-0" aria-hidden="true" />
              <span>{isArabic ? 'حظر كامل للوصول الإداري غير المصرح به' : 'Default-deny RBAC with zero implicit admin access'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Lock className="w-3.5 h-3.5 text-[#C5963A] shrink-0" aria-hidden="true" />
              <span>{isArabic ? 'تخزين رمز الجلسة في الذاكرة فقط' : 'In-memory RS256 session tokens with server revocation'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#C5963A] shrink-0" aria-hidden="true" />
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

        <div className="relative z-10 shrink-0 text-[11px] text-[#9FB2CA] flex flex-wrap items-center justify-between gap-2 pt-1.5">
          <span>
            {statusMeta?.jwtAlgorithm ? `Auth: ${statusMeta.jwtAlgorithm}` : 'Auth: RS256 Server-Verified'}
          </span>
          <div className="flex items-center gap-2" aria-label="Enabled GCC jurisdictions">
            {GCC_ACTIVE_COUNTRIES.slice(0, 3).map((country) => (
              <span
                key={country.code}
                title={`${country.code} – ${country.nameEn} (${country.callingCode})`}
                className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[#D6E0EC]"
              >
                <CountryFlagIcon code={country.code} size="xs" decorative />
                <span>{country.callingCode}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Sign-In Form Panel */}
      <div className="flex-1 lg:h-full lg:overflow-y-auto flex items-center justify-center px-6 py-6 sm:px-10 lg:py-4">
        <div className="w-full max-w-md space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-[22px] font-bold text-[#10233F]">
              {showBootstrap
                ? isArabic
                  ? 'تهيئة مساحة العمل لأول مرة'
                  : 'Initialize Workspace'
                : showRegister
                ? isArabic
                  ? 'تسجيل مؤسسة جديدة'
                  : 'Register New Organization'
                : isArabic
                ? 'تسجيل الدخول الآمن'
                : 'Sign in to your workspace'}
            </h2>
            <p className="text-sm text-[#5B6B82]">
              {showBootstrap
                ? isArabic
                  ? 'أدخل مفتاح التهيئة المعتمد من الخادم وكلمة مرور قوية.'
                  : 'Provide the server-configured bootstrap secret and a strong password.'
                : showRegister
                ? isArabic
                  ? 'أنشئ مساحة عمل مستقلة لمستأجر جديد مع حساب مسؤول المؤسسة.'
                  : 'Provision an isolated tenant workspace with a dedicated company administrator account.'
                : isArabic
                ? 'استخدم بيانات حساب المؤسسة للوصول إلى الوحدات المحمية.'
                : 'Enter your enterprise credentials to access protected modules.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FDF1F1] border border-[#EFC7C7] text-xs text-[#9C2F35]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3 rounded-xl bg-[#ECF7F1] border border-[#BCE2CB] text-xs text-[#1F6B43]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {!CLIENT_DEMO_DISABLED && statusMeta?.demoLoginEnabled && (
            <div
              data-testid="demo-login-card"
              className="rounded-2xl border border-[#C5963A]/45 bg-[#10233F] text-white p-4 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#C5963A]" aria-hidden="true" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E6C987]">
                      {isArabic ? 'وصول تجريبي مؤقت' : 'Temporary Demo Access'}
                    </span>
                  </div>
                  <h3 className="font-display text-[15px] font-bold text-white leading-snug">
                    {isArabic ? 'تجربة المنصة بنقرة واحدة' : 'Explore the Platform in One Click'}
                  </h3>
                  <p className="text-[11.5px] text-[#C9D6E6] leading-relaxed">
                    {isArabic
                      ? 'دخول مباشر إلى جلسة خادم حقيقية ببيانات اصطناعية. يتم تعطيله تلقائياً في بيئة الإنتاج.'
                      : 'Authenticates directly into a real server-backed demo session with synthetic data. Automatically disabled in production.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={isLoading}
                className="w-full h-10 rounded-lg bg-[#B8862B] hover:bg-[#9F7322] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <PlayCircle className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isLoading
                    ? isArabic
                      ? 'جاري تسجيل الدخول التجريبي...'
                      : 'Launching Demo Workspace...'
                    : isArabic
                    ? 'دخول فوري إلى لوحة التحكم التجريبية'
                    : 'Launch Demo Workspace'}
                </span>
                <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="bg-white border border-[#E7E2D8] rounded-2xl p-5 shadow-sm space-y-4">
            {showBootstrap ? (
              <form onSubmit={handleBootstrap} className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="bootstrap-secret" className="block text-xs font-semibold text-[#10233F]">
                    {isArabic ? 'مفتاح التهيئة (BOOTSTRAP_SECRET)' : 'Bootstrap Secret'}
                  </label>
                  <input
                    id="bootstrap-secret"
                    type="password"
                    required
                    value={bootstrapSecret}
                    onChange={(e) => setBootstrapSecret(e.target.value)}
                    placeholder="Minimum 16 characters"
                    className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="bootstrap-password" className="block text-xs font-semibold text-[#10233F]">
                    {isArabic ? 'كلمة مرور الحسابات الأولية' : 'Initial Account Password'}
                  </label>
                  <input
                    id="bootstrap-password"
                    type="password"
                    required
                    minLength={12}
                    value={bootstrapPassword}
                    onChange={(e) => setBootstrapPassword(e.target.value)}
                    placeholder="Minimum 12 characters"
                    className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-10 rounded-lg bg-[#B8862B] hover:bg-[#9F7322] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{isLoading ? (isArabic ? 'جاري التهيئة...' : 'Initializing...') : isArabic ? 'إكمال التهيئة' : 'Claim & Initialize'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowBootstrap(false)}
                  className="w-full text-xs text-[#5B6B82] hover:text-[#10233F] cursor-pointer"
                >
                  {isArabic ? 'العودة لتسجيل الدخول' : 'Back to sign in'}
                </button>
              </form>
            ) : showRegister ? (
              <form onSubmit={handleRegisterOrg} className="space-y-3" data-testid="org-register-form">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="reg-tenant-code" className="block text-xs font-semibold text-[#10233F]">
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
                      className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm font-mono text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="reg-country" className="block text-xs font-semibold text-[#10233F]">
                      {isArabic ? 'الدولة الأساسية' : 'Primary Jurisdiction'}
                    </label>
                    <select
                      id="reg-country"
                      value={regCountry}
                      onChange={(e) => setRegCountry(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                    >
                      <option value="AE">AE — UAE (AED)</option>
                      <option value="SA">SA — Saudi Arabia (SAR)</option>
                      <option value="QA">QA — Qatar (QAR)</option>
                      <option value="BH">BH — Bahrain (BHD)</option>
                      <option value="OM">OM — Oman (OMR)</option>
                      <option value="KW">KW — Kuwait (KWD)</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <label htmlFor="reg-tenant-name" className="block text-xs font-semibold text-[#10233F]">
                    {isArabic ? 'اسم المؤسسة' : 'Organization Name'}
                  </label>
                  <input
                    id="reg-tenant-name"
                    type="text"
                    required
                    minLength={2}
                    value={regTenantName}
                    onChange={(e) => setRegTenantName(e.target.value)}
                    placeholder="Al Noor Industrial Holdings"
                    className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="reg-model" className="block text-xs font-semibold text-[#10233F]">
                    {isArabic ? 'نموذج التشغيل' : 'Operating Model'}
                  </label>
                  <select
                    id="reg-model"
                    value={regModel}
                    onChange={(e) =>
                      setRegModel(e.target.value as 'SELF_SERVICE_CORPORATE' | 'CONSULTANCY')
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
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
                    <label htmlFor="reg-admin-name" className="block text-xs font-semibold text-[#10233F]">
                      {isArabic ? 'اسم المسؤول' : 'Admin Full Name'}
                    </label>
                    <input
                      id="reg-admin-name"
                      type="text"
                      required
                      minLength={2}
                      value={regAdminName}
                      onChange={(e) => setRegAdminName(e.target.value)}
                      placeholder="Amina Al Mansoori"
                      className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="reg-admin-email" className="block text-xs font-semibold text-[#10233F]">
                      {isArabic ? 'بريد المسؤول' : 'Admin Email'}
                    </label>
                    <input
                      id="reg-admin-email"
                      type="email"
                      required
                      value={regAdminEmail}
                      onChange={(e) => setRegAdminEmail(e.target.value)}
                      placeholder="admin@company.ae"
                      className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label htmlFor="reg-admin-password" className="block text-xs font-semibold text-[#10233F]">
                    {isArabic ? 'كلمة مرور المسؤول (١٢ حرفاً على الأقل)' : 'Admin Password (min 12 chars)'}
                  </label>
                  <input
                    id="reg-admin-password"
                    type="password"
                    required
                    minLength={12}
                    value={regAdminPassword}
                    onChange={(e) => setRegAdminPassword(e.target.value)}
                    placeholder="Minimum 12 characters"
                    className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-10 rounded-lg bg-[#10233F] hover:bg-[#193357] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <Building2 className="w-4 h-4 text-[#C5963A]" aria-hidden="true" />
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
                  onClick={() => {
                    setShowRegister(false);
                    setError(null);
                  }}
                  className="w-full text-xs text-[#5B6B82] hover:text-[#10233F] cursor-pointer"
                >
                  {isArabic ? 'العودة لتسجيل الدخول' : 'Back to sign in'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-[#10233F]">
                    {isArabic ? 'البريد الإلكتروني الوظيفي' : 'Work Email'}
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-password" className="block text-xs font-semibold text-[#10233F]">
                    {isArabic ? 'كلمة المرور' : 'Password'}
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                  />
                </div>

                {showMfa && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-mfa" className="block text-xs font-semibold text-[#10233F]">
                      {isArabic ? 'رمز التحقق الثنائي (MFA)' : 'Authenticator Code (MFA)'}
                    </label>
                    <input
                      id="auth-mfa"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      placeholder="123456"
                      className="w-full h-10 px-3 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] text-sm font-mono tracking-widest text-[#10233F] focus:outline-none focus:border-[#B8862B] focus:ring-2 focus:ring-[#B8862B]/20"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-10 rounded-lg bg-[#10233F] hover:bg-[#193357] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{isLoading ? (isArabic ? 'جاري التحقق...' : 'Signing in...') : isArabic ? 'تسجيل الدخول' : 'Sign In'}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowRegister(true);
                    setError(null);
                    setNotice(null);
                  }}
                  className="w-full h-9 rounded-lg border border-[#E2DDD2] bg-white hover:bg-[#FAF9F6] text-[#10233F] text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#B8862B]" aria-hidden="true" />
                  <span>{isArabic ? 'تسجيل مؤسسة جديدة (مستأجر مستقل)' : 'Register New Organization'}</span>
                </button>
              </form>
            )}

            <div className="relative flex items-center py-0.5">
              <div className="flex-1 border-t border-[#EAE5DA]" />
              <span className="px-3 text-[11px] text-[#7D8A9E]">
                {isArabic ? 'أو' : 'or'}
              </span>
              <div className="flex-1 border-t border-[#EAE5DA]" />
            </div>

            <button
              type="button"
              onClick={onEnterRestrictedPreview}
              className="w-full h-10 px-4 rounded-lg border border-[#D8D2C6] bg-[#FAF9F6] hover:bg-[#F2EFE8] text-[#10233F] text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Eye className="w-4 h-4 text-[#B8862B]" aria-hidden="true" />
              <span>
                {isArabic
                  ? 'معاينة محدودة للعرض (قراءة فقط · بدون صلاحيات إدارية)'
                  : 'Enter Restricted Read-Only Preview (Non-Privileged)'}
              </span>
            </button>

            <p className="text-[11px] leading-relaxed text-[#6E7C90] text-center">
              {isArabic
                ? 'وضع المعاينة لا يمنح صلاحيات المشرف العام أو الموافقات أو الوصول إلى إعدادات الأمان.'
                : 'Preview mode enforces least-privilege read-only scope. Privileged approvals, admin settings, and tenant mutations require verified sign-in.'}
            </p>
          </div>

          {statusMeta?.bootstrapEnabled && !statusMeta?.bootstrapClaimed && !showBootstrap && (
            <button
              type="button"
              onClick={() => setShowBootstrap(true)}
              className="w-full text-center text-xs font-medium text-[#B8862B] hover:underline cursor-pointer"
            >
              {isArabic ? 'تهيئة مساحة العمل لأول مرة' : 'First-run workspace initialization'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
