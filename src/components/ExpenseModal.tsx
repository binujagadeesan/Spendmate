import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import { Category, Expense, PaymentMethod } from '../types.ts';
import { getLocalTodayStr, paiseToRupeesInput } from '../utils/format.ts';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  onCategoryCreated?: (category: Category) => void;
  categories: Category[];
  editingExpense?: Expense | null;
  defaultDate?: string;
}

const METHODS: PaymentMethod[] = ['UPI', 'Cash', 'Card'];

export function ExpenseModal({
  open,
  onClose,
  onSaved,
  onCategoryCreated,
  categories,
  editingExpense,
  defaultDate,
}: ExpenseModalProps) {
  const [amountRupees, setAmountRupees] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);
  const [addedCats, setAddedCats] = useState<Category[]>([]);

  const allCategories = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) map.set(c.id, c);
    for (const c of addedCats) map.set(c.id, c);
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
  }, [categories, addedCats]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowNewCat(false);
    setNewCatName('');
    setAddedCats([]);
    if (editingExpense) {
      setAmountRupees(paiseToRupeesInput(editingExpense.amountPaise));
      setCategoryId(editingExpense.categoryId);
      setDate(editingExpense.date);
      setDescription(editingExpense.description);
      setPaymentMethod(editingExpense.paymentMethod);
    } else {
      setAmountRupees('');
      setCategoryId('');
      setDate('');
      setDescription('');
      setPaymentMethod('UPI');
    }
  }, [open, editingExpense, defaultDate]);

  useEffect(() => {
    if (!open || !categoryId) return;
    if (allCategories.length > 0 && !allCategories.some((cat) => cat.id === categoryId)) {
      setCategoryId('');
    }
  }, [open, allCategories, categoryId]);

  async function handleQuickAddCategory() {
    const trimmed = newCatName.trim();
    if (trimmed.length < 2) {
      setError('Category name must be at least 2 characters.');
      return;
    }
    setError(null);
    setCreatingCat(true);
    try {
      const res = await apiRequest<{ category: Category }>('/categories', {
        method: 'POST',
        body: JSON.stringify({ name: trimmed, color: '#059669' }),
      });
      setAddedCats((prev) => [...prev, res.category]);
      setCategoryId(res.category.id);
      setNewCatName('');
      setShowNewCat(false);
      if (onCategoryCreated) {
        onCategoryCreated(res.category);
      } else {
        onSaved();
      }
    } catch (err) {
      setError((err as Error).message || 'Could not add category.');
    } finally {
      setCreatingCat(false);
    }
  }

  if (!open) return null;

  const isFutureSelection = Boolean(date) && date > getLocalTodayStr();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const num = Number(amountRupees);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter an amount greater than ₹0.');
      return;
    }
    if (!categoryId) {
      setError('Select a category.');
      return;
    }
    if (!date) {
      setError('Select a date.');
      return;
    }
    setLoading(true);
    try {
      const payload = {
        amountRupees: num,
        categoryId,
        date,
        description: description.trim(),
        paymentMethod,
      };
      if (editingExpense) {
        await apiRequest(`/expenses/${editingExpense.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/expenses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Could not save expense.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="expense-modal-title" className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {editingExpense ? 'Edit expense' : 'Add expense'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="h-10 w-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="exp-amount" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Amount (INR)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-base font-medium text-slate-500">
                ₹
              </span>
              <input
                id="exp-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                autoFocus
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="0.00"
                className="w-full h-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-4 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="exp-category" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Category <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setShowNewCat((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{showNewCat ? 'Close' : 'New'}</span>
                </button>
              </div>
              <select
                id="exp-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
                className={`w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600 ${
                  categoryId ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                <option value="" disabled>
                  Select category...
                </option>
                {allCategories.map((cat) => (
                  <option key={cat.id} value={cat.id} className="text-slate-900 dark:text-white">
                    {cat.name}
                  </option>
                ))}
              </select>
              {showNewCat && (
                <div className="flex items-center gap-1.5 pt-1">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="New category name"
                    maxLength={60}
                    className="flex-1 min-w-0 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={creatingCat}
                    onClick={handleQuickAddCategory}
                    className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {creatingCat ? '...' : 'Add'}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="exp-date" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Date <span className="text-red-500">*</span>
              </label>
              <input
                id="exp-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </div>
          </div>

          {isFutureSelection && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Future-dated entries are saved to your list but excluded from cumulative and monthly totals until that date arrives.
            </p>
          )}

          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Payment method
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                    paymentMethod === m
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-desc" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Description
            </label>
            <input
              id="exp-desc"
              type="text"
              maxLength={240}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Afternoon filter coffee & snacks"
              className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {loading ? 'Saving...' : editingExpense ? 'Save changes' : 'Save expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
