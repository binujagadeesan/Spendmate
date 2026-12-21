import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import { Category, DailyCumulativeRow, Expense, PaymentMethod } from '../types.ts';
import { resolveCategoryEmoji, resolveCategoryImageUrl } from '../utils/categoryVisuals.ts';
import {
  formatFullDate,
  formatInr,
  formatMonthLabel,
  formatShortDate,
  getLocalTodayStr,
  shiftMonth,
} from '../utils/format.ts';

interface ExpensesViewProps {
  expenses: Expense[];
  categories: Category[];
  dailySeries: DailyCumulativeRow[];
  monthlyTotalPaise: number;
  selectedMonth: string;
  onMonthChange: (month: string) => void;
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onChanged: () => void;
}

export function ExpensesView({
  expenses,
  categories,
  dailySeries,
  monthlyTotalPaise,
  selectedMonth,
  onMonthChange,
  onAddExpense,
  onEditExpense,
  onChanged,
}: ExpensesViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [activeSubView, setActiveSubView] = useState<'transactions' | 'cumulative'>('transactions');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = getLocalTodayStr();

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.categoryId !== categoryFilter) return false;
      if (methodFilter !== 'all' && e.paymentMethod !== methodFilter) return false;
      if (q) {
        const hay = `${e.description} ${e.categoryName} ${e.paymentMethod} ${e.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, categoryFilter, methodFilter, search]);

  const hasActiveFilter =
    categoryFilter !== 'all' || methodFilter !== 'all' || search.trim().length > 0;

  const selectedCategoryName = useMemo(
    () => categories.find((c) => c.id === categoryFilter)?.name || null,
    [categories, categoryFilter]
  );

  const categoryIconMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.icon])),
    [categories]
  );

  const filteredCurrentExpenses = useMemo(
    () => filteredExpenses.filter((e) => e.date <= today),
    [filteredExpenses, today]
  );

  const filteredTotalPaise = useMemo(
    () => filteredCurrentExpenses.reduce((sum, e) => sum + e.amountPaise, 0),
    [filteredCurrentExpenses]
  );

  const filterLabel =
    selectedCategoryName && methodFilter !== 'all'
      ? `${selectedCategoryName} (${methodFilter})`
      : selectedCategoryName
      ? selectedCategoryName
      : methodFilter !== 'all'
      ? methodFilter
      : 'Filtered';

  const cumulativeRows = useMemo(
    () => dailySeries.filter((row) => !row.isFuture && row.dailyTotalPaise > 0),
    [dailySeries]
  );

  async function handleDelete(id: string) {
    setDeleting(true);
    setError(null);
    try {
      await apiRequest(`/expenses/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      onChanged();
    } catch (err) {
      setError((err as Error).message || 'Could not delete expense.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Expenses
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            {formatMonthLabel(selectedMonth)} ·{' '}
            {hasActiveFilter ? (
              <>
                <span>{filterLabel} total </span>
                <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatInr(filteredTotalPaise)}
                </span>
                <span className="text-slate-500 dark:text-slate-500">
                  {' '}
                  ({filteredCurrentExpenses.length}{' '}
                  {filteredCurrentExpenses.length === 1 ? 'item' : 'items'} · of{' '}
                  <span className="font-mono tabular-nums">{formatInr(monthlyTotalPaise)}</span>)
                </span>
              </>
            ) : (
              <>
                Total{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                  {formatInr(monthlyTotalPaise)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <button
              type="button"
              onClick={() => onMonthChange(shiftMonth(selectedMonth, -1))}
              aria-label="Previous month"
              className="h-10 w-10 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-l-xl"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2.5 text-sm font-medium whitespace-nowrap">
              {formatMonthLabel(selectedMonth)}
            </span>
            <button
              type="button"
              onClick={() => onMonthChange(shiftMonth(selectedMonth, 1))}
              aria-label="Next month"
              className="h-10 w-10 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-r-xl"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={onAddExpense}
            className="h-10 px-4 rounded-xl theme-btn text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Sub-view switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setActiveSubView('transactions')}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeSubView === 'transactions'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Transactions
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('cumulative')}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeSubView === 'cumulative'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Daily cumulative
          </button>
        </div>

        {activeSubView === 'transactions' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial sm:w-52">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search description..."
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 text-sm"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm"
            >
              <option value="all">All categories</option>
              {Array.from(categories)
                .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>

            <div className="inline-flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl">
              {(['all', 'UPI', 'Cash', 'Card'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethodFilter(m)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    methodFilter === m
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m === 'all' ? 'All' : m}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {activeSubView === 'cumulative' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Daily cumulative history
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Cumulative spending from the 1st of {formatMonthLabel(selectedMonth)} through each active day. Future dates are excluded.
            </p>
          </div>
          {cumulativeRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No completed-day spending in {formatMonthLabel(selectedMonth)} yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">Date</th>
                    <th className="py-3 px-4 text-right">Entries</th>
                    <th className="py-3 px-4 text-right">Day total</th>
                    <th className="py-3 px-5 text-right">Cumulative</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {cumulativeRows.map((row) => (
                    <tr key={row.date} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatFullDate(row.date)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {row.transactionCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {formatInr(row.dailyTotalPaise)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {formatInr(row.cumulativeTotalPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {filteredExpenses.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No expenses match this view
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Record a daily expense or adjust your filters to see entries.
              </p>
              <button
                type="button"
                onClick={onAddExpense}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl theme-btn text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                <span>Add expense</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">Date</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredExpenses.map((exp) => {
                    const isFuture = exp.date > today;
                    const confirming = confirmDeleteId === exp.id;
                    return (
                      <tr key={exp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-5 whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {formatShortDate(exp.date)}
                          {isFuture && (
                            <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">
                              Future
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-900 dark:text-slate-100 max-w-xs truncate">
                          {exp.description || exp.categoryName}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {(() => {
                            const customIcon = categoryIconMap.get(exp.categoryId);
                            const imgUrl = resolveCategoryImageUrl(exp.categoryName, customIcon);
                            return (
                              <span className="inline-flex items-center gap-1.5">
                                {imgUrl ? (
                                  <img
                                    src={imgUrl}
                                    alt=""
                                    className="h-5 w-7 rounded object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                                  />
                                ) : (
                                  <span aria-hidden="true">
                                    {resolveCategoryEmoji(exp.categoryName, customIcon)}
                                  </span>
                                )}
                                <span>{exp.categoryName}</span>
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {exp.paymentMethod}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {formatInr(exp.amountPaise)}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {confirming ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => handleDelete(exp.id)}
                                className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                              >
                                {deleting ? '...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs text-slate-600 dark:text-slate-400 hover:underline"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditExpense(exp)}
                                aria-label="Edit expense"
                                className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(exp.id)}
                                aria-label="Delete expense"
                                className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
