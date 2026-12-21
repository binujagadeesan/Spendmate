import { FormEvent, useEffect, useState } from 'react';
import { Check, LogOut, Moon, Sun } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  COUNTRY_CODES,
  combineCountryAndMobile,
  splitCountryAndMobile,
} from '../utils/countryCodes.ts';

export function SettingsView() {
  const { user, theme, toggleTheme, updateProfile, logout } = useAuth();
  const initialPhone = splitCountryAndMobile(user?.mobile);
  const [name, setName] = useState(user?.name || '');
  const [countryCode, setCountryCode] = useState(initialPhone.dialCode);
  const [mobile, setMobile] = useState(initialPhone.localNumber);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(user?.name || '');
    const parsed = splitCountryAndMobile(user?.mobile);
    setCountryCode(parsed.dialCode);
    setMobile(parsed.localNumber);
  }, [user?.name, user?.mobile]);

  async function handleSaveName(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const fullMobile = combineCountryAndMobile(countryCode, mobile);
      await updateProfile({ name: name.trim(), mobile: fullMobile });
      setNotice('Profile updated.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setNotice(res.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Manage your profile, appearance, and account security.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <Check className="h-4 w-4" />
          <span>{notice}</span>
        </div>
      )}

      {/* Profile */}
      <form
        onSubmit={handleSaveName}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
      >
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Profile
        </h2>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Full name</label>
          <input
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Email</label>
          <input
            disabled
            value={user?.email || ''}
            className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/50 px-3.5 text-sm text-slate-500"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="settings-mobile" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Mobile number <span className="text-xs font-normal text-slate-500">(optional)</span>
          </label>
          <div className="flex gap-2">
            <select
              id="settings-country-code"
              aria-label="Country code"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="h-11 w-[112px] shrink-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-slate-100"
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c.iso} value={c.dialCode}>
                  {c.flag} {c.dialCode} ({c.iso})
                </option>
              ))}
            </select>
            <input
              id="settings-mobile"
              type="tel"
              inputMode="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="e.g. 9876543210"
              autoComplete="tel-national"
              className="flex-1 min-w-0 h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Add your mobile number to sign in with either your email or mobile number.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 h-10 rounded-xl theme-btn text-sm font-semibold shadow-xs"
        >
          Save profile
        </button>
      </form>

      {/* Appearance */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Appearance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Currently using {theme === 'dark' ? 'Dark' : 'Light'} mode.
          </p>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span>Switch to {theme === 'dark' ? 'light' : 'dark'}</span>
        </button>
      </div>

      {/* Password */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
      >
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Change password
        </h2>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Current password</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">New password</label>
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="At least 8 characters"
            className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold"
        >
          Update password
        </button>
      </form>

      <div className="pt-2">
        <button
          type="button"
          onClick={logout}
          className="h-10 px-4 rounded-xl border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-sm font-medium inline-flex items-center gap-2 hover:bg-red-50 dark:hover:bg-red-950/30"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
}
