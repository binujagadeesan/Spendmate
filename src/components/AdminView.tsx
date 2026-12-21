import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  ImagePlus,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatInr } from '../utils/format.ts';
import { resolveCategoryVisual } from '../utils/categoryVisuals.ts';

interface AdminStats {
  userCount: number;
  expenseCount: number;
  groupCount: number;
  totalSpendPaise: number;
}

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  mobile: string;
  createdAt: string;
  expenseCount: number;
  totalSpendPaise: number;
}

interface AdminCategoryRow {
  name: string;
  color: string;
  icon: string;
  count: number;
}

interface AdminUserDetail {
  user: {
    id: string;
    name: string;
    email: string;
    mobile: string;
    createdAt: string;
  };
  expenses: Array<{
    id: string;
    date: string;
    description: string;
    categoryName: string;
    categoryColor: string;
    paymentMethod: string;
    amountPaise: number;
  }>;
  groups: Array<{
    id: string;
    name: string;
    category: string;
    color: string;
    inviteCode: string;
    memberCount: number;
    expenseCount: number;
    totalSpendPaise: number;
    createdAt: string;
  }>;
}

const QUICK_EMOJIS = ['🍽️', '☕', '🥤', '🚗', '🛍️', '🎬', '🏠', '⚡', '🩺', '💳', '🏋️', '🏨', '🍺', '🎂', '⛽', '✈️', '📱', '🎁', '💰', '📦'];

export function AdminView() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [categories, setCategories] = useState<AdminCategoryRow[]>([]);
  const [catDrafts, setCatDrafts] = useState<Record<string, string>>({});
  const [newCatName, setNewCatName] = useState('');
  const [newCatEmoji, setNewCatEmoji] = useState('');
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [savingCat, setSavingCat] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/overview', { credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!res.ok) {
        setError(data?.error || 'Could not load admin overview.');
        return;
      }
      setAuthenticated(true);
      setStats(data.stats);
      setUsers(Array.isArray(data.users) ? data.users : []);
      const cats: AdminCategoryRow[] = Array.isArray(data.categories) ? data.categories : [];
      setCategories(cats);
      const drafts: Record<string, string> = {};
      for (const c of cats) drafts[c.name] = c.icon || '';
      setCatDrafts(drafts);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Invalid username or password.');
        return;
      }
      setPassword('');
      await loadOverview();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/admin/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    setAuthenticated(false);
    setStats(null);
    setUsers([]);
  }

  function handleSuggestEmoji(label: string) {
    const cleaned = label.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    if (!cleaned) return;
    const visual = resolveCategoryVisual(cleaned, '#059669');
    if (visual?.emoji) {
      setNewCatEmoji(visual.emoji);
      setNotice(`Suggested ${visual.emoji} for "${cleaned}". Click Apply emoji to save.`);
    }
  }

  function handleImageUpload(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
    const seed = newCatName.trim() || file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
    handleSuggestEmoji(seed);
  }

  async function handleSaveEmoji(categoryName: string, icon: string) {
    setSavingCat(categoryName);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/categories/emoji', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: categoryName.trim(), icon: icon.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not update category emoji.');
        return;
      }
      setNotice(`Updated "${categoryName}" emoji across ${data.matched ?? 0} user record(s).`);
      setNewCatName('');
      setNewCatEmoji('');
      await loadOverview();
    } catch {
      setError('Network error while saving emoji.');
    } finally {
      setSavingCat(null);
    }
  }

  async function handleViewUser(userId: string) {
    setDetailLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}/details`, { credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not load user details.');
        return;
      }
      setSelectedDetail(data as AdminUserDetail);
    } catch {
      setError('Network error while loading user details.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDeleteUser(userId: string) {
    setDeletingId(userId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not delete user.');
        return;
      }
      setConfirmId(null);
      await loadOverview();
    } catch {
      setError('Network error while deleting user.');
    } finally {
      setDeletingId(null);
    }
  }

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.mobile.toLowerCase().includes(q)
    );
  }, [users, search]);

  if (checking) {
    return (
      <div className="min-h-screen app-canvas flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <Shield className="h-5 w-5 text-emerald-700 animate-pulse" />
          <span>Checking admin session...</span>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen app-canvas text-slate-900 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl theme-badge flex items-center justify-center shrink-0">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">SpendMate Admin</h1>
              <p className="text-xs text-slate-600">Sign in with your admin username and password.</p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-username" className="block text-sm font-medium text-slate-700">
                Username
              </label>
              <input
                id="admin-username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter admin username"
                className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl theme-btn text-sm font-semibold disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign in to Admin'}
            </button>
          </form>

          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to SpendMate</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen app-canvas text-slate-900">
      <header className="theme-bar border-b sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg theme-badge flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <span className="font-display text-base font-bold">SpendMate</span>
              <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Admin
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>App</span>
            </a>
            <button
              type="button"
              onClick={loadOverview}
              disabled={loading}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-3 rounded-lg border border-red-200 text-red-700 bg-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border p-4">
            <p className="text-xs font-medium text-slate-600">Total users</p>
            <p className="font-mono text-2xl font-bold mt-1">{stats?.userCount ?? 0}</p>
          </div>
          <div className="bg-white rounded-2xl border p-4">
            <p className="text-xs font-medium text-slate-600">Total expenses</p>
            <p className="font-mono text-2xl font-bold mt-1">{stats?.expenseCount ?? 0}</p>
          </div>
          <div className="bg-white rounded-2xl border p-4">
            <p className="text-xs font-medium text-slate-600">Total groups</p>
            <p className="font-mono text-2xl font-bold mt-1">{stats?.groupCount ?? 0}</p>
          </div>
          <div className="bg-white rounded-2xl border p-4">
            <p className="text-xs font-medium text-slate-600">Total spend</p>
            <p className="font-mono text-2xl font-bold mt-1 text-emerald-700">
              {formatInr(stats?.totalSpendPaise ?? 0)}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-700" />
              <h2 className="font-display text-base font-semibold">
                Registered users ({filteredUsers.length})
              </h2>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, or mobile..."
                className="w-full h-10 rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold">
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Expenses</th>
                  <th className="px-4 py-3 text-right">Total spend</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium whitespace-nowrap">{u.name}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{u.email}</td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        {u.mobile || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{u.expenseCount}</td>
                      <td className="px-4 py-3 text-right font-mono font-medium">
                        {formatInr(u.totalSpendPaise)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {confirmId === u.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === u.id}
                              onClick={() => handleDeleteUser(u.id)}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold"
                            >
                              {deletingId === u.id ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(null)}
                              className="px-2 py-1 rounded-lg border border-slate-300 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={detailLoading}
                              onClick={() => handleViewUser(u.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(u.id)}
                              aria-label={`Delete ${u.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div className="bg-white rounded-2xl border overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200/70 space-y-3">
            <div>
              <h2 className="font-display text-base font-semibold">
                Category emojis ({categories.length})
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Assign or update emojis for budget & expense categories across all users.
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newCatName.trim()) handleSaveEmoji(newCatName, newCatEmoji);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Category name (e.g. Food)"
                className="flex-1 h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={newCatEmoji}
                onChange={(e) => setNewCatEmoji(e.target.value)}
                placeholder="Emoji (e.g. 🍽️)"
                className="w-full sm:w-32 h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-center"
              />
              <button
                type="button"
                onClick={() => handleSuggestEmoji(newCatName)}
                disabled={!newCatName.trim()}
                className="h-10 px-3 rounded-xl border border-emerald-300 bg-white text-emerald-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 hover:bg-emerald-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI Suggest</span>
              </button>
              <label className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50 whitespace-nowrap">
                <ImagePlus className="h-3.5 w-3.5" />
                <span>Upload image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    handleImageUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="submit"
                disabled={!newCatName.trim() || savingCat === newCatName}
                className="h-10 px-4 rounded-xl theme-btn text-sm font-semibold disabled:opacity-60 whitespace-nowrap"
              >
                Apply emoji
              </button>
            </form>
            {uploadedPreview && (
              <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-white w-fit">
                <img
                  src={uploadedPreview}
                  alt="Uploaded preview"
                  className="h-10 w-10 rounded-lg object-cover border border-slate-200"
                />
                <div className="text-xs">
                  <p className="font-medium text-slate-800">
                    Converted to emoji: <span className="text-base ml-1">{newCatEmoji || '—'}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setUploadedPreview(null)}
                    className="text-slate-500 hover:text-slate-800 underline"
                  >
                    Clear preview
                  </button>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setNewCatEmoji(emoji)}
                  className="h-8 w-8 rounded-lg border border-slate-200 bg-white text-base hover:bg-emerald-50 flex items-center justify-center"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {categories.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500">
              No categories in MongoDB yet. Categories appear once users sign up.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs font-semibold">
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Users</th>
                    <th className="px-4 py-3">Emoji / icon</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {categories.map((c) => (
                    <tr key={c.name}>
                      <td className="px-4 py-3 font-medium whitespace-nowrap">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full mr-2"
                          style={{ backgroundColor: c.color }}
                        />
                        {c.name}
                      </td>
                      <td className="px-4 py-3 font-mono">{c.count}</td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          value={catDrafts[c.name] ?? ''}
                          onChange={(e) =>
                            setCatDrafts((prev) => ({ ...prev, [c.name]: e.target.value }))
                          }
                          placeholder="e.g. 🍔"
                          className="h-9 w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-center"
                        />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={savingCat === c.name}
                          onClick={() => handleSaveEmoji(c.name, catDrafts[c.name] ?? '')}
                          className="h-8 px-3 rounded-lg theme-btn text-xs font-semibold disabled:opacity-60"
                        >
                          {savingCat === c.name ? 'Saving...' : 'Save'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {selectedDetail && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setSelectedDetail(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[85vh] overflow-y-auto bg-white rounded-2xl border shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 theme-bar border-b px-5 py-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {selectedDetail.user.name}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {selectedDetail.user.email}
                  {selectedDetail.user.mobile ? ` · 📱 ${selectedDetail.user.mobile}` : ' · No phone number'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                aria-label="Close"
                className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-200/70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-6">
              {/* Groups Created */}
              <div className="space-y-2.5">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Groups created ({selectedDetail.groups.length})
                </h3>
                {selectedDetail.groups.length === 0 ? (
                  <p className="text-sm text-slate-500">No groups created by this user.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedDetail.groups.map((g) => (
                      <div
                        key={g.id}
                        className="rounded-xl border border-slate-200 p-3.5 bg-white"
                        style={{ borderLeftWidth: 4, borderLeftColor: g.color }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-sm text-slate-900 truncate">{g.name}</p>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {g.category}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          Code: <span className="font-mono font-semibold">{g.inviteCode}</span> · {g.memberCount} members · {g.expenseCount} bills
                        </p>
                        <p className="font-mono text-sm font-bold text-emerald-700 mt-1">
                          {formatInr(g.totalSpendPaise)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Personal Expenses */}
              <div className="space-y-2.5">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Expenses ({selectedDetail.expenses.length})
                </h3>
                {selectedDetail.expenses.length === 0 ? (
                  <p className="text-sm text-slate-500">No expenses recorded by this user.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs font-semibold">
                          <th className="px-3 py-2.5">Date</th>
                          <th className="px-3 py-2.5">Description</th>
                          <th className="px-3 py-2.5">Category</th>
                          <th className="px-3 py-2.5">Method</th>
                          <th className="px-3 py-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60">
                        {selectedDetail.expenses.map((exp) => (
                          <tr key={exp.id}>
                            <td className="px-3 py-2 whitespace-nowrap font-mono text-xs">{exp.date}</td>
                            <td className="px-3 py-2">{exp.description || '—'}</td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span
                                className="inline-block h-2 w-2 rounded-full mr-1.5"
                                style={{ backgroundColor: exp.categoryColor }}
                              />
                              {exp.categoryName}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">{exp.paymentMethod}</td>
                            <td className="px-3 py-2 text-right font-mono font-semibold whitespace-nowrap">
                              {formatInr(exp.amountPaise)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
