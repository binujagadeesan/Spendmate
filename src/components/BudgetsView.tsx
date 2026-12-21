import { CSSProperties, FormEvent, useState } from 'react';
import { AlertTriangle, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import { BudgetResponse, Category, CategoryBudgetSummary } from '../types.ts';
import {
  CATEGORY_ICON_OPTIONS,
  CATEGORY_IMAGE_OPTIONS,
  resolveCategoryEmoji,
  resolveCategoryImageUrl,
  resolveCategoryVisual,
} from '../utils/categoryVisuals.ts';
import { formatInr, formatMonthLabel, formatShortDate, paiseToRupeesInput } from '../utils/format.ts';

interface BudgetsViewProps {
  budgetData: BudgetResponse | null;
  categories: Category[];
  onChanged: () => void;
  onCategoryCreated?: (category: Category) => void;
  onCategoryUpdated?: (category: Category) => void;
  onCategoryDeleted?: (categoryId: string) => void;
}

const COLOR_OPTIONS = ['#059669', '#D97706', '#2563EB', '#7C3AED', '#DB2777', '#0F766E', '#DC2626', '#64748B'];

export function BudgetsView({
  budgetData,
  categories,
  onChanged,
  onCategoryCreated,
  onCategoryUpdated,
  onCategoryDeleted,
}: BudgetsViewProps) {
  const [editingCat, setEditingCat] = useState<CategoryBudgetSummary | null>(null);
  const [dailyInput, setDailyInput] = useState('');
  const [monthlyInput, setMonthlyInput] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#059669');
  const [creatingCat, setCreatingCat] = useState(false);

  const [editingCategoryMeta, setEditingCategoryMeta] = useState<{
    id: string;
    name: string;
    color: string;
    icon: string;
  } | null>(null);
  const [savingCategoryMeta, setSavingCategoryMeta] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{
    categoryId: string;
    categoryName: string;
  } | null>(null);
  const [deletingCat, setDeletingCat] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const categoryMetaMap = new Map(categories.map((c) => [c.id, c]));

  function openEditBudget(summary: CategoryBudgetSummary) {
    setError(null);
    setNotice(null);
    setEditingCat(summary);
    setDailyInput(paiseToRupeesInput(summary.dailyLimitPaise));
    setMonthlyInput(paiseToRupeesInput(summary.monthlyLimitPaise));
  }

  async function saveBudget(e: FormEvent) {
    e.preventDefault();
    if (!editingCat) return;
    setError(null);
    setSavingBudget(true);
    try {
      await apiRequest('/budgets', {
        method: 'PUT',
        body: JSON.stringify({
          categoryId: editingCat.categoryId,
          dailyLimitRupees: dailyInput.trim() === '' ? null : Number(dailyInput),
          monthlyLimitRupees: monthlyInput.trim() === '' ? null : Number(monthlyInput),
        }),
      });
      setNotice(`Saved budgets for ${editingCat.categoryName}.`);
      setEditingCat(null);
      onChanged();
    } catch (err) {
      setError((err as Error).message || 'Could not save budget.');
    } finally {
      setSavingBudget(false);
    }
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setError(null);
    setNotice(null);
    setCreatingCat(true);
    try {
      const res = await apiRequest<{ category: Category }>('/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName.trim(), color: newCatColor }),
      });
      setNotice(`Added category "${res.category.name}".`);
      setNewCatName('');
      if (onCategoryCreated) {
        onCategoryCreated(res.category);
      } else {
        onChanged();
      }
    } catch (err) {
      setError((err as Error).message || 'Could not add category.');
    } finally {
      setCreatingCat(false);
    }
  }

  function openEditCategoryMeta(item: CategoryBudgetSummary) {
    setError(null);
    setNotice(null);
    const meta = categoryMetaMap.get(item.categoryId);
    setEditingCategoryMeta({
      id: item.categoryId,
      name: item.categoryName,
      color: item.categoryColor,
      icon: meta?.icon || '',
    });
  }

  async function handleSaveCategoryMeta(e: FormEvent) {
    e.preventDefault();
    if (!editingCategoryMeta || !editingCategoryMeta.name.trim()) return;
    setError(null);
    setNotice(null);
    setSavingCategoryMeta(true);
    try {
      const res = await apiRequest<{ category: Category }>(
        `/categories/${editingCategoryMeta.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: editingCategoryMeta.name.trim(),
            color: editingCategoryMeta.color,
            icon: editingCategoryMeta.icon,
          }),
        }
      );
      setNotice(`Updated category "${res.category.name}".`);
      setEditingCategoryMeta(null);
      if (onCategoryUpdated) {
        onCategoryUpdated(res.category);
      } else {
        onChanged();
      }
    } catch (err) {
      setError((err as Error).message || 'Could not update category.');
    } finally {
      setSavingCategoryMeta(false);
    }
  }

  async function handleConfirmDeleteCategory() {
    if (!deleteTarget) return;
    setError(null);
    setNotice(null);
    setDeletingCat(true);
    try {
      await apiRequest(`/categories/${deleteTarget.categoryId}`, { method: 'DELETE' });
      const { categoryId, categoryName } = deleteTarget;
      setDeleteTarget(null);
      setNotice(`Deleted category "${categoryName}".`);
      if (onCategoryDeleted) {
        onCategoryDeleted(categoryId);
      } else {
        onChanged();
      }
    } catch (err) {
      setError((err as Error).message || 'Could not delete category.');
    } finally {
      setDeletingCat(false);
    }
  }

  const summaries = budgetData?.summaries || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Budgets & categories
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          {budgetData
            ? `${formatMonthLabel(budgetData.month)} · Daily check for ${formatShortDate(budgetData.date)}`
            : 'Configure daily and monthly limits per category'}
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Overall Summary Strip */}
      {budgetData && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total monthly budget</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
              {budgetData.totalMonthlyBudgetPaise > 0 ? formatInr(budgetData.totalMonthlyBudgetPaise) : 'Not set'}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total spent this month</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
              {formatInr(budgetData.totalMonthlySpentPaise)}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Remaining budget</p>
            <p
              className={`font-mono tabular-nums text-2xl font-semibold ${
                budgetData.remainingMonthlyBudgetPaise !== null && budgetData.remainingMonthlyBudgetPaise < 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {budgetData.remainingMonthlyBudgetPaise !== null
                ? formatInr(budgetData.remainingMonthlyBudgetPaise)
                : '—'}
            </p>
          </div>
        </div>
      )}

      {/* Add Custom Category */}
      <form
        onSubmit={handleCreateCategory}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Add custom category
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Default categories are included automatically; add custom ones for specific habits.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-2.5 flex-1">
            {(() => {
              const previewVisual = resolveCategoryVisual(newCatName || 'New', newCatColor);
              return (
                <div
                  className={`h-10 ${previewVisual.imageUrl ? 'w-14' : 'w-10'} rounded-xl border flex items-center justify-center text-lg shrink-0 select-none overflow-hidden`}
                  style={{
                    backgroundColor: previewVisual.bgTint,
                    borderColor: previewVisual.borderTint,
                  }}
                  title="Auto-matched icon preview"
                >
                  {previewVisual.imageUrl ? (
                    <img
                      src={previewVisual.imageUrl}
                      alt={newCatName}
                      className="h-full w-full object-cover"
                    />
                  ) : newCatName.trim() ? (
                    previewVisual.emoji
                  ) : (
                    '✨'
                  )}
                </div>
              );
            })()}
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g. Pub, Gym & Fitness, Birthday"
              className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {COLOR_OPTIONS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Color ${color}`}
                onClick={() => setNewCatColor(color)}
                className={`h-7 w-7 rounded-lg transition-transform ${
                  newCatColor === color ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-105' : ''
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>

          <button
            type="submit"
            disabled={creatingCat}
            className="h-10 px-4 rounded-xl theme-btn disabled:opacity-60 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{creatingCat ? 'Adding...' : 'Add category'}</span>
          </button>
        </div>
      </form>

      {/* Category Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {summaries.map((item) => {
          const isOver = item.dailyStatus === 'over' || item.monthlyStatus === 'over';
          const isWithin = !isOver && (item.dailyStatus === 'within' || item.monthlyStatus === 'within');
          const catMeta = categoryMetaMap.get(item.categoryId);
          const visual = resolveCategoryVisual(
            item.categoryName,
            isOver ? '#DC2626' : item.categoryColor,
            catMeta?.icon
          );
          const dailyPct = item.dailyLimitPaise
            ? Math.min(100, Math.round((item.todaySpentPaise / item.dailyLimitPaise) * 100))
            : 0;
          const monthlyPct = item.monthlyLimitPaise
            ? Math.min(100, Math.round((item.monthSpentPaise / item.monthlyLimitPaise) * 100))
            : 0;

          return (
            <div
              key={item.categoryId}
              className={`rounded-2xl border p-5 space-y-4 transition-colors ${
                isOver
                  ? 'bg-red-50/90 dark:bg-red-950/35 border-red-300 dark:border-red-900/70 border-l-4 border-l-red-600'
                  : 'cat-card'
              }`}
              style={
                !isOver
                  ? ({
                      '--cat-bg': visual.cardBg,
                      '--cat-bg-dark': visual.cardBgDark,
                      '--cat-border': visual.cardBorder,
                      '--cat-border-dark': visual.cardBorderDark,
                      '--cat-accent': visual.accentColor,
                    } as CSSProperties)
                  : undefined
              }
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`h-11 ${visual.imageUrl ? 'w-16' : 'w-11'} rounded-2xl border flex items-center justify-center text-xl shrink-0 select-none overflow-hidden`}
                    style={{
                      backgroundColor: visual.bgTint,
                      borderColor: visual.borderTint,
                    }}
                    aria-hidden="true"
                  >
                    {visual.imageUrl ? (
                      <img
                        src={visual.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      visual.emoji
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2
                      className={`font-display text-base font-semibold truncate ${
                        isOver ? 'text-red-800 dark:text-red-200' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {item.categoryName}
                    </h2>
                    <p
                      className={`text-xs ${
                        isOver
                          ? 'text-red-700 dark:text-red-300 font-medium'
                          : isWithin
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {isOver ? 'Over budget' : isWithin ? 'Within budget' : 'No budget limit set'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditBudget(item)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300/80 dark:border-slate-700 bg-white/85 dark:bg-slate-900/85 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Set limit
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditCategoryMeta(item)}
                    aria-label={`Edit ${item.categoryName}`}
                    title={`Edit ${item.categoryName}`}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setDeleteTarget({
                        categoryId: item.categoryId,
                        categoryName: item.categoryName,
                      });
                    }}
                    aria-label={`Delete ${item.categoryName}`}
                    title={`Delete ${item.categoryName}`}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {/* Daily progress */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400">Daily spending</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                      {formatInr(item.todaySpentPaise)}
                      {item.dailyLimitPaise ? ` / ${formatInr(item.dailyLimitPaise)}` : ''}
                    </span>
                  </div>
                  {item.dailyLimitPaise && (
                    <div className="h-2 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.dailyStatus === 'over' ? 'bg-red-600' : 'bg-emerald-600'}`}
                        style={{ width: `${dailyPct}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Monthly progress */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400">Monthly spending</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                      {formatInr(item.monthSpentPaise)}
                      {item.monthlyLimitPaise ? ` / ${formatInr(item.monthlyLimitPaise)}` : ''}
                    </span>
                  </div>
                  {item.monthlyLimitPaise && (
                    <div className="h-2 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.monthlyStatus === 'over' ? 'bg-red-600' : 'bg-emerald-600'}`}
                        style={{ width: `${monthlyPct}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {item.warningMessage && (
                <div className="flex items-start gap-2 pt-2 border-t border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{item.warningMessage}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Edit Category Modal */}
      {editingCategoryMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveCategoryMeta}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center gap-3">
              {(() => {
                const preview = resolveCategoryVisual(
                  editingCategoryMeta.name,
                  editingCategoryMeta.color,
                  editingCategoryMeta.icon
                );
                return (
                  <div
                    className={`h-12 ${preview.imageUrl ? 'w-16' : 'w-12'} rounded-2xl border flex items-center justify-center text-2xl shrink-0 select-none overflow-hidden`}
                    style={{ backgroundColor: preview.bgTint, borderColor: preview.borderTint }}
                  >
                    {preview.imageUrl ? (
                      <img
                        src={preview.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      preview.emoji
                    )}
                  </div>
                );
              })()}
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Edit category
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Update the name, color, or icon image.
                </p>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="edit-cat-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Category name
              </label>
              <input
                id="edit-cat-name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={editingCategoryMeta.name}
                onChange={(e) =>
                  setEditingCategoryMeta((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                }
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Color
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {COLOR_OPTIONS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Color ${color}`}
                    onClick={() =>
                      setEditingCategoryMeta((prev) => (prev ? { ...prev, color } : prev))
                    }
                    className={`h-8 w-8 rounded-lg transition-transform ${
                      editingCategoryMeta.color === color
                        ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-105'
                        : ''
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Icon / image
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setEditingCategoryMeta((prev) => (prev ? { ...prev, icon: '' } : prev))
                  }
                  className={`text-xs font-medium px-2 py-0.5 rounded-md inline-flex items-center gap-1.5 ${
                    !editingCategoryMeta.icon
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span>Auto (</span>
                  {(() => {
                    const autoImg = resolveCategoryImageUrl(editingCategoryMeta.name);
                    return autoImg ? (
                      <img
                        src={autoImg}
                        alt=""
                        className="h-4 w-6 rounded-xs object-cover inline-block"
                      />
                    ) : (
                      <span>{resolveCategoryEmoji(editingCategoryMeta.name)}</span>
                    );
                  })()}
                  <span>)</span>
                </button>
              </div>
              <div className="grid grid-cols-8 gap-1.5 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                {CATEGORY_IMAGE_OPTIONS.map((img) => {
                  const autoMatched =
                    !editingCategoryMeta.icon &&
                    resolveCategoryImageUrl(editingCategoryMeta.name) === img.url;
                  const active = editingCategoryMeta.icon === img.key || autoMatched;
                  return (
                    <button
                      key={img.key}
                      type="button"
                      title={img.label}
                      aria-label={img.label}
                      onClick={() =>
                        setEditingCategoryMeta((prev) =>
                          prev ? { ...prev, icon: img.key } : prev
                        )
                      }
                      className={`h-9 rounded-lg overflow-hidden flex items-center justify-center p-0.5 transition-colors ${
                        active
                          ? 'bg-emerald-100 dark:bg-emerald-900/60 ring-2 ring-emerald-500'
                          : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <img
                        src={img.url}
                        alt={img.label}
                        className="h-full w-full object-cover rounded-md"
                      />
                    </button>
                  );
                })}
                {CATEGORY_ICON_OPTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() =>
                      setEditingCategoryMeta((prev) => (prev ? { ...prev, icon: emoji } : prev))
                    }
                    className={`h-9 rounded-lg text-lg flex items-center justify-center transition-colors ${
                      editingCategoryMeta.icon === emoji
                        ? 'bg-emerald-100 dark:bg-emerald-900/60 ring-2 ring-emerald-500'
                        : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingCategoryMeta(null);
                  setError(null);
                }}
                className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCategoryMeta}
                className="flex-1 h-10 rounded-xl theme-btn disabled:opacity-60 text-sm font-semibold"
              >
                {savingCategoryMeta ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Category Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Delete category?
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Are you sure you want to delete <strong>{deleteTarget.categoryName}</strong>? Categories with existing expenses cannot be deleted until those expenses are removed or moved.
              </p>
            </div>
            {error && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setError(null);
                }}
                className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingCat}
                onClick={handleConfirmDeleteCategory}
                className="flex-1 h-10 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {deletingCat ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Budget Modal */}
      {editingCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={saveBudget}
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Set budget: {editingCat.categoryName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Leave blank to remove a limit. Overspending alerts trigger automatically whenever spending exceeds either limit.
            </p>

            <div className="space-y-1.5">
              <label htmlFor="budget-daily" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Daily limit (INR)
              </label>
              <input
                id="budget-daily"
                type="number"
                min="0"
                step="1"
                value={dailyInput}
                onChange={(e) => setDailyInput(e.target.value)}
                placeholder="e.g. 100"
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 font-mono tabular-nums text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="budget-monthly" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Monthly limit (INR)
              </label>
              <input
                id="budget-monthly"
                type="number"
                min="0"
                step="1"
                value={monthlyInput}
                onChange={(e) => setMonthlyInput(e.target.value)}
                placeholder="e.g. 3000"
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 font-mono tabular-nums text-sm"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBudget}
                className="flex-1 h-10 rounded-xl theme-btn text-sm font-semibold"
              >
                {savingBudget ? 'Saving...' : 'Save budget'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
