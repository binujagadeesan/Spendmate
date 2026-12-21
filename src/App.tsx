import { Component, ErrorInfo, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Moon,
  PiggyBank,
  ReceiptText,
  Settings,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest } from './api/client.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { BudgetsView } from './components/BudgetsView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ExpenseModal } from './components/ExpenseModal.tsx';
import { ExpensesView } from './components/ExpensesView.tsx';
import { GroupsView } from './components/GroupsView.tsx';
import { ReportType, ReportsView } from './components/ReportsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import {
  BootstrapResponse,
  BudgetResponse,
  Category,
  DashboardData,
  Expense,
  GroupListItem,
} from './types.ts';
import { getCurrentMonthStr, getLocalTodayStr } from './utils/format.ts';

type Tab = 'dashboard' | 'expenses' | 'budgets' | 'groups' | 'reports' | 'settings';

const VALID_TABS: Tab[] = ['dashboard', 'expenses', 'budgets', 'groups', 'reports', 'settings'];
const ACTIVE_TAB_KEY = 'spendmate_active_tab';

function readInitialTab(): Tab {
  try {
    const saved = sessionStorage.getItem(ACTIVE_TAB_KEY);
    if (saved && VALID_TABS.includes(saved as Tab)) {
      return saved as Tab;
    }
  } catch {
    // ignore storage errors
  }
  return 'dashboard';
}

class ViewErrorBoundary extends Component<
  { viewName: string; onBack: () => void; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[SpendMate] Render error in ${this.props.viewName}:`, error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-2xl p-6 space-y-3">
          <h2 className="font-display text-lg font-semibold text-red-700 dark:text-red-400">
            Could not open {this.props.viewName}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 font-mono break-words">
            {this.state.error.message || 'Unexpected error while rendering this view.'}
          </p>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ error: null });
                this.props.onBack();
              }}
              className="h-9 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const NAV_ITEMS: Array<{ id: Tab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'expenses', label: 'Expenses', icon: ReceiptText },
  { id: 'budgets', label: 'Budgets', icon: PiggyBank },
  { id: 'groups', label: 'Groups', icon: Users },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
];

function SpendMateShell() {
  const { user, restoring, initialBootstrap, theme, toggleTheme, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>(readInitialTab);
  const [selectedDate, setSelectedDate] = useState(getLocalTodayStr());
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr());

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [budgetData, setBudgetData] = useState<BudgetResponse | null>(null);
  const [groupsList, setGroupsList] = useState<GroupListItem[] | undefined>(undefined);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [reportInitialType, setReportInitialType] = useState<ReportType>('monthly');
  const [dataVersion, setDataVersion] = useState(0);
  const [visitedTabs, setVisitedTabs] = useState<Record<Tab, boolean>>(() => {
    const initial = readInitialTab();
    return {
      dashboard: initial === 'dashboard',
      expenses: initial === 'expenses',
      budgets: initial === 'budgets',
      groups: initial === 'groups',
      reports: initial === 'reports',
      settings: initial === 'settings',
    };
  });
  const refreshSeqRef = useRef(0);
  const consumedBootstrapRef = useRef<BootstrapResponse | null>(null);

  const navigateTab = useCallback((tab: Tab) => {
    setActiveTab(tab);
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    const seq = ++refreshSeqRef.current;
    setLoading(true);
    setError(null);
    const today = getLocalTodayStr();
    try {
      const data = await apiRequest<BootstrapResponse>(
        `/bootstrap?date=${selectedDate}&month=${selectedMonth}&today=${today}`
      );
      // Ignore stale responses if a newer refresh was triggered while in flight.
      if (seq !== refreshSeqRef.current) return;
      setDashboard(data.dashboard);
      setCategories(data.categories);
      setExpenses(data.expenses);
      setBudgetData(data.budgets);
      if (Array.isArray(data.groups)) {
        setGroupsList(data.groups);
      }
      setDataVersion((v) => v + 1);
    } catch (err) {
      if (seq !== refreshSeqRef.current) return;
      setError((err as Error).message || 'Could not load SpendMate data.');
    } finally {
      if (seq === refreshSeqRef.current) {
        setLoading(false);
      }
    }
  }, [user, selectedDate, selectedMonth]);

  const handleCategoryCreated = useCallback(
    (category: Category) => {
      setCategories((prev) => {
        const map = new Map<string, Category>();
        for (const c of prev) map.set(c.id, c);
        map.set(category.id, category);
        return Array.from(map.values()).sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
        );
      });
      setBudgetData((prev) => {
        if (!prev) return prev;
        if (prev.summaries.some((s) => s.categoryId === category.id)) return prev;
        const nextSummaries = [
          ...prev.summaries,
          {
            categoryId: category.id,
            categoryName: category.name,
            categoryColor: category.color,
            todaySpentPaise: 0,
            monthSpentPaise: 0,
            dailyLimitPaise: null,
            monthlyLimitPaise: null,
            dailyStatus: 'none' as const,
            monthlyStatus: 'none' as const,
            dailyExceededByPaise: 0,
            monthlyExceededByPaise: 0,
            dailyRemainingPaise: null,
            monthlyRemainingPaise: null,
            warningMessage: null,
          },
        ].sort((a, b) =>
          a.categoryName.localeCompare(b.categoryName, undefined, { sensitivity: 'base' })
        );
        return { ...prev, summaries: nextSummaries };
      });
      refreshAll();
    },
    [refreshAll]
  );

  const handleCategoryUpdated = useCallback(
    (category: Category) => {
      setCategories((prev) =>
        prev
          .map((c) => (c.id === category.id ? category : c))
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
      );
      setBudgetData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          summaries: prev.summaries
            .map((s) =>
              s.categoryId === category.id
                ? { ...s, categoryName: category.name, categoryColor: category.color }
                : s
            )
            .sort((a, b) =>
              a.categoryName.localeCompare(b.categoryName, undefined, { sensitivity: 'base' })
            ),
        };
      });
      setExpenses((prev) =>
        prev.map((e) =>
          e.categoryId === category.id
            ? { ...e, categoryName: category.name, categoryColor: category.color }
            : e
        )
      );
      refreshAll();
    },
    [refreshAll]
  );

  const handleCategoryDeleted = useCallback(
    (categoryId: string) => {
      setCategories((prev) => prev.filter((c) => c.id !== categoryId));
      setBudgetData((prev) =>
        prev
          ? {
              ...prev,
              summaries: prev.summaries.filter((s) => s.categoryId !== categoryId),
            }
          : prev
      );
      refreshAll();
    },
    [refreshAll]
  );

  useEffect(() => {
    if (user) {
      try {
        sessionStorage.setItem(ACTIVE_TAB_KEY, activeTab);
      } catch {
        // ignore storage errors
      }
    }
  }, [user, activeTab]);

  useEffect(() => {
    if (user) {
      if (
        initialBootstrap &&
        consumedBootstrapRef.current !== initialBootstrap &&
        initialBootstrap.user.id === user.id &&
        initialBootstrap.dashboard.selectedDate === selectedDate &&
        initialBootstrap.dashboard.selectedMonth === selectedMonth
      ) {
        consumedBootstrapRef.current = initialBootstrap;
        setDashboard(initialBootstrap.dashboard);
        setCategories(initialBootstrap.categories);
        setExpenses(initialBootstrap.expenses);
        setBudgetData(initialBootstrap.budgets);
        if (Array.isArray(initialBootstrap.groups)) {
          setGroupsList(initialBootstrap.groups);
        }
        setError(null);
        setLoading(false);
        return;
      }
      refreshAll();
    } else if (!restoring) {
      consumedBootstrapRef.current = null;
      setDashboard(null);
      setCategories([]);
      setExpenses([]);
      setBudgetData(null);
      setGroupsList(undefined);
      setError(null);
      setExpenseModalOpen(false);
      setEditingExpense(null);
      setActiveTab('dashboard');
      setVisitedTabs({
        dashboard: true,
        expenses: false,
        budgets: false,
        groups: false,
        reports: false,
        settings: false,
      });
      try {
        sessionStorage.removeItem(ACTIVE_TAB_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }, [user, restoring, initialBootstrap, selectedDate, selectedMonth, refreshAll]);

  function handleDateChange(nextDate: string) {
    setSelectedDate(nextDate);
    setSelectedMonth(nextDate.slice(0, 7));
  }

  function handleMonthChange(nextMonth: string) {
    setSelectedMonth(nextMonth);
    const today = getLocalTodayStr();
    if (nextMonth === today.slice(0, 7)) {
      setSelectedDate(today);
    } else {
      setSelectedDate(`${nextMonth}-01`);
    }
  }

  function openNewExpense() {
    setEditingExpense(null);
    setExpenseModalOpen(true);
  }

  function openEditExpense(exp: Expense) {
    setEditingExpense(exp);
    setExpenseModalOpen(true);
  }

  if (restoring) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
          <div className="h-8 w-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center animate-pulse">
            <Wallet className="h-4 w-4" />
          </div>
          <span>Restoring your session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="h-8 w-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Wallet className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            SpendMate
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => navigateTab('settings')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'settings'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span>Settings</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {user.name}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Compact Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="font-display text-base font-bold tracking-tight">SpendMate</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="h-10 w-10 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigateTab('settings')}
              aria-label="Settings"
              className="h-10 w-10 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {visitedTabs.dashboard && (
            <div className={activeTab === 'dashboard' ? 'block' : 'hidden'}>
              <DashboardView
                data={dashboard}
                loading={loading}
                error={error}
                selectedDate={selectedDate}
                selectedMonth={selectedMonth}
                isDark={theme === 'dark'}
                onDateChange={handleDateChange}
                onMonthChange={handleMonthChange}
                onAddExpense={openNewExpense}
                onNavigate={(tab) => navigateTab(tab)}
                onOpenComparison={() => {
                  setReportInitialType('comparison');
                  navigateTab('reports');
                }}
              />
            </div>
          )}

          {visitedTabs.expenses && (
            <div className={activeTab === 'expenses' ? 'block' : 'hidden'}>
              <ExpensesView
                expenses={expenses}
                categories={categories}
                dailySeries={dashboard?.dailySeries || []}
                monthlyTotalPaise={dashboard?.monthlyTotalPaise || 0}
                selectedMonth={selectedMonth}
                onMonthChange={handleMonthChange}
                onAddExpense={openNewExpense}
                onEditExpense={openEditExpense}
                onChanged={refreshAll}
              />
            </div>
          )}

          {visitedTabs.budgets && (
            <div className={activeTab === 'budgets' ? 'block' : 'hidden'}>
              <BudgetsView
                budgetData={budgetData}
                categories={categories}
                onChanged={refreshAll}
                onCategoryCreated={handleCategoryCreated}
                onCategoryUpdated={handleCategoryUpdated}
                onCategoryDeleted={handleCategoryDeleted}
              />
            </div>
          )}

          {visitedTabs.groups && (
            <div className={activeTab === 'groups' ? 'block' : 'hidden'}>
              <ViewErrorBoundary viewName="Groups" onBack={() => navigateTab('dashboard')}>
                <GroupsView initialGroups={groupsList} onGlobalRefresh={refreshAll} />
              </ViewErrorBoundary>
            </div>
          )}

          {visitedTabs.reports && (
            <div className={activeTab === 'reports' ? 'block' : 'hidden'}>
              <ViewErrorBoundary viewName="Reports" onBack={() => navigateTab('dashboard')}>
                <ReportsView
                  initialType={reportInitialType}
                  isDark={theme === 'dark'}
                  dataVersion={dataVersion}
                />
              </ViewErrorBoundary>
            </div>
          )}

          {visitedTabs.settings && (
            <div className={activeTab === 'settings' ? 'block' : 'hidden'}>
              <SettingsView />
            </div>
          )}
        </main>

        {/* Mobile Fixed Bottom Navigation (5 tabs, <= 60px height) */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} />
                <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <ExpenseModal
        open={expenseModalOpen}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSaved={refreshAll}
        onCategoryCreated={handleCategoryCreated}
        categories={categories}
        editingExpense={editingExpense}
        defaultDate={selectedDate}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SpendMateShell />
    </AuthProvider>
  );
}
