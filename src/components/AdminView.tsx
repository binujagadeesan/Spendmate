import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Download,
  Eye,
  LayoutDashboard,
  LogOut,
  Moon,
  PieChart as PieChartIcon,
  RefreshCw,
  Search,
  Shield,
  Sun,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatInr } from '../utils/format.ts';

interface AdminStats {
  userCount: number;
  expenseCount: number;
  groupCount: number;
  totalSpendPaise: number;
  activeToday?: number;
}

interface AdminAnalytics {
  activeToday: number;
  dailySeries: Array<{ date: string; label: string; logins: number; signups: number }>;
  comparison: Array<{ period: string; logins: number; signups: number }>;
  pieData: Array<{ name: string; value: number }>;
}

const PIE_COLORS = ['#059669', '#0EA5E9', '#F59E0B', '#94A3B8'];

type AdminTab = 'overview' | 'trend' | 'pie' | 'comparison' | 'users';

const ADMIN_NAV: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'trend', label: 'Login trend', icon: TrendingUp },
  { id: 'pie', label: 'Activity pie', icon: PieChartIcon },
  { id: 'comparison', label: '7-day compare', icon: BarChart3 },
  { id: 'users', label: 'Users', icon: Users },
];

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  mobile: string;
  createdAt: string;
  expenseCount: number;
  totalSpendPaise: number;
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

export function AdminView() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [syncingMysql, setSyncingMysql] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('spendmate_admin_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('spendmate_admin_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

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
      setAnalytics(data.analytics || null);
      setUsers(Array.isArray(data.users) ? data.users : []);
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

  async function handleSyncMysql() {
    setSyncingMysql(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/sync-mysql', {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not sync to MySQL.');
        return;
      }
      const c = data.counts || {};
      setNotice(
        `Synced to MySQL: ${c.users ?? 0} users, ${c.categories ?? 0} categories, ${c.expenses ?? 0} expenses, ${c.budgets ?? 0} budgets, ${c.groups ?? 0} groups.`
      );
    } catch {
      setError('Network error while syncing to MySQL.');
    } finally {
      setSyncingMysql(false);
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
    <div className="min-h-screen app-canvas text-slate-900 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 border-r theme-bar z-30">
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-slate-200/70 shrink-0">
          <div className="h-8 w-8 rounded-lg theme-badge flex items-center justify-center shrink-0">
            <Wallet className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <span className="font-display text-base font-bold">SpendMate</span>
            <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              Admin
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Admin navigation">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'theme-nav-active'
                    : 'text-slate-600 hover:bg-emerald-50/70 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200/70 space-y-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsDark((v) => !v)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              window.location.href = '/api/admin/export-logins';
            }}
            className="w-full h-9 px-3 rounded-lg theme-btn text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            disabled={syncingMysql}
            onClick={handleSyncMysql}
            className="w-full h-9 px-3 rounded-lg border border-emerald-300 bg-white text-emerald-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingMysql ? 'animate-spin' : ''}`} />
            <span>{syncingMysql ? 'Syncing MySQL...' : 'Sync to MySQL'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              window.location.href = '/api/admin/export-mysql';
            }}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export MySQL (.sql)</span>
          </button>
          <a
            href="/"
            className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to App</span>
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-9 px-3 rounded-lg border border-red-200 text-red-700 bg-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="lg:hidden sticky top-0 z-20 theme-bar border-b">
          <div className="px-4 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-lg theme-badge flex items-center justify-center">
                <Wallet className="h-4 w-4" />
              </div>
              <span className="font-display text-sm font-bold">SpendMate Admin</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsDark((v) => !v)}
                aria-label="Toggle theme"
                className="h-8 w-8 rounded-lg border border-slate-300 bg-white inline-flex items-center justify-center"
              >
                {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={loadOverview}
                disabled={loading}
                aria-label="Refresh"
                className="h-8 w-8 rounded-lg border border-slate-300 bg-white inline-flex items-center justify-center"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="h-8 w-8 rounded-lg border border-red-200 text-red-700 bg-white inline-flex items-center justify-center"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="flex gap-1 px-3 pb-2 overflow-x-auto">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                    active ? 'theme-nav-active' : 'text-slate-600'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              {ADMIN_NAV.find((n) => n.id === activeTab)?.label}
            </h1>
            <button
              type="button"
              onClick={loadOverview}
              disabled={loading}
              className="hidden lg:inline-flex h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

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

          {activeTab === 'overview' && (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border p-5">
                <p className="text-xs font-medium text-slate-600">Total users</p>
                <p className="font-mono text-3xl font-bold mt-1">{stats?.userCount ?? 0}</p>
              </div>
              <div className="bg-white rounded-2xl border p-5">
                <p className="text-xs font-medium text-slate-600">Active today</p>
                <p className="font-mono text-3xl font-bold mt-1 text-emerald-700">
                  {stats?.activeToday ?? 0}
                </p>
              </div>
              <div className="bg-white rounded-2xl border p-5">
                <p className="text-xs font-medium text-slate-600">Total expenses</p>
                <p className="font-mono text-3xl font-bold mt-1">{stats?.expenseCount ?? 0}</p>
              </div>
              <div className="bg-white rounded-2xl border p-5">
                <p className="text-xs font-medium text-slate-600">Total groups</p>
                <p className="font-mono text-3xl font-bold mt-1">{stats?.groupCount ?? 0}</p>
              </div>
              <div className="bg-white rounded-2xl border p-5 col-span-2 lg:col-span-2">
                <p className="text-xs font-medium text-slate-600">Total spend across all users</p>
                <p className="font-mono text-3xl font-bold mt-1 text-emerald-700">
                  {formatInr(stats?.totalSpendPaise ?? 0)}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'trend' && analytics && (
            <div className="bg-white rounded-2xl border p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Daily logins & signups (last 14 days)
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = '/api/admin/export-logins';
                  }}
                  className="h-8 px-3 rounded-lg theme-btn text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export Excel</span>
                </button>
              </div>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#d1fae5" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area
                      type="monotone"
                      dataKey="logins"
                      name="Logins"
                      stroke="#059669"
                      fill="#a7f3d0"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="signups"
                      name="Signups"
                      stroke="#0EA5E9"
                      fill="#bae6fd"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {activeTab === 'pie' && analytics && (
            <div className="bg-white rounded-2xl border p-5">
              <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
                User activity breakdown
              </h2>
              <div className="h-80">
                {analytics.pieData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500">
                    No user activity yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={105}
                        label
                        isAnimationActive={false}
                      >
                        {analytics.pieData.map((entry, idx) => (
                          <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

          {activeTab === 'comparison' && analytics && (
            <div className="bg-white rounded-2xl border p-5">
              <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
                7-day comparison (previous vs last 7 days)
              </h2>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.comparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#d1fae5" />
                    <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="logins" name="Logins" fill="#059669" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="signups" name="Signups" fill="#0EA5E9" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {activeTab === 'users' && (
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
          )}
        </main>
      </div>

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
