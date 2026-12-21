import { FormEvent, useEffect, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Moon, Sun, Wallet } from 'lucide-react';
import { apiRequest, warmupApi } from '../api/client.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  COUNTRY_CODES,
  DEFAULT_COUNTRY_CODE,
  combineCountryAndMobile,
} from '../utils/countryCodes.ts';

type Mode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthScreen() {
  const { login, register, theme, toggleTheme } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [resetToken, setResetToken] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_CODE);
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Wake up the serverless API & MongoDB connection while the user types credentials.
  useEffect(() => {
    warmupApi();
    try {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('resetToken');
      if (token && token.length >= 16) {
        setResetToken(token);
        setMode('reset');
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        if (!email.trim() && !mobile.trim()) {
          setError('Enter your email address or mobile number.');
          setLoading(false);
          return;
        }
        const fullMobile = combineCountryAndMobile(countryCode, mobile);
        await login({ email: email.trim(), mobile: fullMobile, password });
      } else if (mode === 'register') {
        const fullMobile = combineCountryAndMobile(countryCode, mobile);
        await register(name.trim(), email.trim(), password, fullMobile);
      } else if (mode === 'reset') {
        const res = await apiRequest<{ message: string }>('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken, newPassword: password }),
        });
        setNotice(res.message);
        setPassword('');
        setResetToken('');
        setMode('login');
        try {
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch {
          // ignore
        }
      } else {
        const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        });
        setNotice(res.message);
      }
    } catch (err) {
      setError((err as Error).message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen app-canvas text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Compact Top Bar */}
      <header className="flex items-center justify-between px-6 py-4 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl theme-badge flex items-center justify-center shrink-0 shadow-xs">
            <Wallet className="h-5 w-5" strokeWidth={2} />
          </div>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            SpendMate
          </span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="h-10 w-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      {/* Main Split Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-6">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          {/* Editorial Overview (Desktop Left) */}
          <div className="hidden lg:block lg:col-span-6 space-y-8">
            <div className="space-y-4">
              <p className="text-sm font-medium theme-text">
                Personal & group finance in INR
              </p>
              <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
                Track every rupee and settle shared bills without guesswork.
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg">
                Monitor daily cumulative spending, catch category overspending before month-end, and split group expenses with verified payment tracking.
              </p>
            </div>

            <div className="space-y-5 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Daily cumulative ledger
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                  Automatically rolls up month-to-date totals and excludes future-dated entries.
                </p>
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Daily & monthly category budgets
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                  Instant alerts show the exact amount exceeded whenever a category goes over budget.
                </p>
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Verified group settlements
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                  Supports equal and custom splits, partial payments, and explicit payment verification before marking shares paid.
                </p>
              </div>
            </div>
          </div>

          {/* Auth Card */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {mode === 'login'
                    ? 'Sign in to SpendMate'
                    : mode === 'register'
                    ? 'Create your account'
                    : mode === 'reset'
                    ? 'Set a new password'
                    : 'Reset your password'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {mode === 'login'
                    ? 'Enter your email or mobile number and password.'
                    : mode === 'register'
                    ? 'Start tracking personal expenses and shared group bills.'
                    : mode === 'reset'
                    ? 'Enter a new password (at least 8 characters) for your account.'
                    : 'Enter your registered email to receive a password reset link.'}
                </p>
              </div>

              {mode !== 'forgot' && mode !== 'reset' && (
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      mode === 'register'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Create account
                  </button>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300"
                >
                  {notice}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      Full name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Aarav Sharma"
                      className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                    />
                  </div>
                )}

                {mode !== 'reset' && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      Email address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required={mode !== 'login'}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                    />
                  </div>
                )}

                {mode !== 'forgot' && mode !== 'reset' && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-mobile" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      Mobile number <span className="text-xs font-normal text-slate-500">(optional)</span>
                    </label>
                    <div className="flex gap-2">
                      <select
                        id="auth-country-code"
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="h-11 w-[112px] shrink-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.iso} value={c.dialCode}>
                            {c.flag} {c.dialCode} ({c.iso})
                          </option>
                        ))}
                      </select>
                      <input
                        id="auth-mobile"
                        type="tel"
                        inputMode="tel"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="e.g. 9876543210"
                        autoComplete="tel-national"
                        className="flex-1 min-w-0 h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                      />
                    </div>
                  </div>
                )}

                {mode !== 'forgot' && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {mode === 'reset' ? 'New password' : 'Password'}
                    </label>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'register' || mode === 'reset' ? 8 : 1}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          mode === 'register' || mode === 'reset'
                            ? 'At least 8 characters'
                            : 'Enter password'
                        }
                        autoComplete={
                          mode === 'register' || mode === 'reset'
                            ? 'new-password'
                            : 'current-password'
                        }
                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3.5 pr-11 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {mode === 'login' && (
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setError(null);
                            setNotice(null);
                          }}
                          className="text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl theme-btn disabled:opacity-60 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>
                    {loading
                      ? 'Please wait...'
                      : mode === 'login'
                      ? 'Sign in'
                      : mode === 'register'
                      ? 'Create account'
                      : mode === 'reset'
                      ? 'Update password'
                      : 'Send reset link'}
                  </span>
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </button>
              </form>

              {(mode === 'forgot' || mode === 'reset') && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setNotice(null);
                  }}
                  className="w-full text-center text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  Back to sign in
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
