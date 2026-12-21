import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  TrendingDown,
  TrendingUp,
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
import { DashboardData } from '../types.ts';
import {
  formatInr,
  formatMonthLabel,
  formatMonthShort,
  formatShortDate,
  shiftMonth,
} from '../utils/format.ts';

interface DashboardViewProps {
  data: DashboardData | null;
  loading: boolean;
  error: string | null;
  selectedDate: string;
  selectedMonth: string;
  isDark: boolean;
  onDateChange: (date: string) => void;
  onMonthChange: (month: string) => void;
  onAddExpense: () => void;
  onNavigate: (tab: 'expenses' | 'budgets' | 'groups' | 'reports') => void;
  onOpenComparison?: () => void;
}

export function DashboardView({
  data,
  loading,
  error,
  selectedDate,
  selectedMonth,
  isDark,
  onDateChange,
  onMonthChange,
  onAddExpense,
  onNavigate,
  onOpenComparison,
}: DashboardViewProps) {
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    borderRadius: '12px',
    fontSize: '12px',
    color: isDark ? '#F1F5F9' : '#0F172A',
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-6 text-sm text-red-700 dark:text-red-300">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const cumulativeChartData = data.dailySeries
    .filter((d) => !d.isFuture)
    .map((d) => ({
      day: String(d.dayOfMonth),
      date: formatShortDate(d.date),
      cumulative: Math.round(d.cumulativeTotalPaise / 100),
      daily: Math.round(d.dailyTotalPaise / 100),
    }));

  const monthlyChartData = data.monthlyTrend.map((m) => ({
    label: formatMonthShort(m.month),
    total: Math.round(m.totalPaise / 100),
  }));

  const pieData = data.categoryBreakdown.map((c) => ({
    name: c.categoryName,
    value: Math.round(c.monthSpentPaise) / 100,
    paise: c.monthSpentPaise,
    color: c.categoryColor,
  }));

  const remainingBudget = data.remainingMonthlyBudgetPaise;
  const isMonthOverBudget = remainingBudget !== null && remainingBudget < 0;

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            {formatMonthLabel(selectedMonth)} · Cumulative up to {formatShortDate(data.today)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <button
              type="button"
              onClick={() => onMonthChange(shiftMonth(selectedMonth, -1))}
              aria-label="Previous month"
              className="h-10 w-10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-l-xl"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-sm font-medium whitespace-nowrap">
              {formatMonthShort(selectedMonth)}
            </span>
            <button
              type="button"
              onClick={() => onMonthChange(shiftMonth(selectedMonth, 1))}
              aria-label="Next month"
              className="h-10 w-10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-r-xl"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <input
            type="date"
            aria-label="Selected day"
            value={selectedDate}
            onChange={(e) => e.target.value && onDateChange(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
          />

          <button
            type="button"
            onClick={onAddExpense}
            className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Add expense</span>
          </button>
        </div>
      </div>

      {/* Overspending Alerts */}
      {data.overspendingAlerts.length > 0 && (
        <section
          aria-label="Overspending alerts"
          className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-red-700 dark:text-red-300 font-semibold text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Overspending warning ({data.overspendingAlerts.length}{' '}
                {data.overspendingAlerts.length === 1 ? 'category' : 'categories'})
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="text-xs font-medium text-red-700 dark:text-red-300 hover:underline whitespace-nowrap"
            >
              Adjust budgets
            </button>
          </div>
          <div className="divide-y divide-red-200/70 dark:divide-red-900/50">
            {data.overspendingAlerts.map((alert) => (
              <div key={alert.categoryId} className="py-2 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <div>
                  <span className="text-sm font-semibold text-red-800 dark:text-red-200">
                    {alert.categoryName}
                  </span>
                  <span className="text-xs text-red-700 dark:text-red-300 ml-2">
                    {alert.warningMessage}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-xs font-semibold text-red-700 dark:text-red-300 whitespace-nowrap">
                  {alert.dailyExceededByPaise > 0
                    ? `+${formatInr(alert.dailyExceededByPaise)} today`
                    : `+${formatInr(alert.monthlyExceededByPaise)} this month`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Spent on {selectedDate === data.today ? 'today' : formatShortDate(selectedDate)}
          </p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {formatInr(data.snapshot.selectedDayPaise)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Prev day ({formatShortDate(data.snapshot.previousDate)}):{' '}
            <span className="font-mono tabular-nums">{formatInr(data.snapshot.previousDayPaise)}</span>
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Cumulative through {formatShortDate(selectedDate)}
          </p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
            {formatInr(data.snapshot.cumulativeThroughSelectedPaise)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Month-to-date running total
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total spent ({formatMonthShort(selectedMonth)})
          </p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {formatInr(data.monthlyTotalPaise)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {data.futureExcludedCount > 0
              ? `${data.futureExcludedCount} future entry excluded`
              : 'Future dates excluded'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Remaining monthly budget
          </p>
          <p
            className={`font-mono tabular-nums text-2xl font-semibold ${
              isMonthOverBudget
                ? 'text-red-600 dark:text-red-400'
                : remainingBudget !== null
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {remainingBudget !== null ? formatInr(remainingBudget) : 'Not set'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {data.totalMonthlyBudgetPaise > 0
              ? `of ${formatInr(data.totalMonthlyBudgetPaise)} budget`
              : 'Configure limits in Budgets'}
          </p>
        </div>
      </div>

      {/* Main Cumulative Chart + Category Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Daily cumulative spending
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Running total across {formatMonthLabel(selectedMonth)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 whitespace-nowrap"
            >
              <span>View ledger</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {cumulativeChartData.length === 0 || data.monthlyTotalPaise === 0 ? (
            <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No expenses recorded for {formatMonthLabel(selectedMonth)} yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                Add your first expense to plot your daily cumulative curve.
              </p>
              <button
                type="button"
                onClick={onAddExpense}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Log first expense
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cumulativeChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cumFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${v}`}
                    width={58}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.date || ''}
                    formatter={(value: unknown, name: unknown) => [
                      `₹${Number(value).toLocaleString('en-IN')}`,
                      name === 'cumulative' ? 'Cumulative' : 'Day total',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="cumulative"
                    stroke="#059669"
                    strokeWidth={2.2}
                    fill="url(#cumFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Category Breakdown Pie Chart */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              By category
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Budgets
            </button>
          </div>

          {pieData.length === 0 ? (
            <div className="flex-1 min-h-[220px] flex items-center justify-center text-center text-sm text-slate-500 dark:text-slate-400">
              No category spend yet this month.
            </div>
          ) : (
            <div className="flex flex-col flex-1 justify-between gap-4">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: unknown) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Spent']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                {pieData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-slate-700 dark:text-slate-300 truncate">{item.name}</span>
                    </div>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {formatInr(item.paise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Monthly Comparison: Previous vs Current Month */}
      {data.monthlyComparison && (() => {
        const cmp = data.monthlyComparison;
        const prevLabel = formatMonthShort(cmp.previousMonth);
        const currLabel = formatMonthShort(cmp.currentMonth);
        const isIncrease = cmp.diffPaise > 0;
        const isDecrease = cmp.diffPaise < 0;
        const paceDiff = cmp.sameDayDiffPaise;
        const topCats = cmp.categories.slice(0, 6).map((c) => ({
          name: c.categoryName.length > 14 ? `${c.categoryName.slice(0, 13)}…` : c.categoryName,
          fullName: c.categoryName,
          previous: Math.round(c.previousPaise) / 100,
          current: Math.round(c.currentPaise) / 100,
        }));

        return (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Monthly comparison ({prevLabel} vs {currLabel})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {cmp.isPartialMonth
                    ? `Day 1–${cmp.paceDay} pace vs full ${formatMonthLabel(cmp.previousMonth)}`
                    : `Full-month comparison between ${formatMonthLabel(cmp.previousMonth)} and ${formatMonthLabel(cmp.currentMonth)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => (onOpenComparison ? onOpenComparison() : onNavigate('reports'))}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Detailed comparison</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatMonthLabel(cmp.previousMonth)}
                </p>
                <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                  {formatInr(cmp.previousTotalPaise)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {cmp.previousTxCount} txns · Avg {formatInr(cmp.previousAvgDailyPaise)}/day
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatMonthLabel(cmp.currentMonth)}
                </p>
                <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                  {formatInr(cmp.currentTotalPaise)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {cmp.currentTxCount} txns · Avg {formatInr(cmp.currentAvgDailyPaise)}/day
                </p>
              </div>

              <div
                className={`rounded-xl border p-3.5 space-y-1 ${
                  isIncrease
                    ? 'border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/25'
                    : isDecrease
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40'
                }`}
              >
                <p className="text-xs text-slate-600 dark:text-slate-400">Difference</p>
                <div className="flex items-center gap-1.5">
                  {isIncrease ? (
                    <TrendingUp className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
                  ) : isDecrease ? (
                    <TrendingDown className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Minus className="h-4 w-4 text-slate-500 shrink-0" />
                  )}
                  <span
                    className={`font-mono tabular-nums text-lg font-semibold ${
                      isIncrease
                        ? 'text-red-700 dark:text-red-400'
                        : isDecrease
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {cmp.diffPaise > 0 ? `+${formatInr(cmp.diffPaise)}` : formatInr(cmp.diffPaise)}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  {cmp.changePercent !== null
                    ? `${cmp.changePercent > 0 ? '+' : ''}${cmp.changePercent.toFixed(1)}% vs ${prevLabel}`
                    : cmp.currentTotalPaise > 0
                    ? `No spend in ${prevLabel}`
                    : 'No spend in either month'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {cmp.isPartialMonth ? `Same-day pace (Day 1–${cmp.paceDay})` : 'Daily average change'}
                </p>
                <p
                  className={`font-mono tabular-nums text-lg font-semibold ${
                    paceDiff > 0
                      ? 'text-red-600 dark:text-red-400'
                      : paceDiff < 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {cmp.isPartialMonth
                    ? paceDiff > 0
                      ? `+${formatInr(paceDiff)}`
                      : formatInr(paceDiff)
                    : cmp.currentAvgDailyPaise - cmp.previousAvgDailyPaise > 0
                    ? `+${formatInr(cmp.currentAvgDailyPaise - cmp.previousAvgDailyPaise)}/d`
                    : `${formatInr(cmp.currentAvgDailyPaise - cmp.previousAvgDailyPaise)}/d`}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {cmp.isPartialMonth
                    ? `${formatInr(cmp.sameDayCurrentPaise)} vs ${formatInr(cmp.sameDayPreviousPaise)} in ${prevLabel}`
                    : `${formatInr(cmp.currentAvgDailyPaise)} vs ${formatInr(cmp.previousAvgDailyPaise)}/day`}
                </p>
              </div>
            </div>

            {topCats.length > 0 ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topCats} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `₹${v}`}
                      width={58}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                      formatter={(value: unknown, name: unknown) => [
                        `₹${Number(value).toLocaleString('en-IN')}`,
                        name === 'previous' ? prevLabel : currLabel,
                      ]}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '12px' }}
                      formatter={(value) => (value === 'previous' ? prevLabel : currLabel)}
                    />
                    <Bar dataKey="previous" fill={isDark ? '#475569' : '#94A3B8'} radius={[5, 5, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                    <Bar dataKey="current" fill="#059669" radius={[5, 5, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No expenses recorded in {prevLabel} or {currLabel} to compare yet.
              </div>
            )}
          </section>
        );
      })()}

      {/* Monthly Trend + Recent Transactions + Group Balances */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-1">
            Monthly spending trend
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Last 6 months total
          </p>
          <div className="h-52 w-full mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                  width={54}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: unknown) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Total']}
                />
                <Bar dataKey="total" fill="#0F766E" radius={[6, 6, 0, 0]} maxBarSize={38} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent transactions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              See all
            </button>
          </div>

          {data.recentTransactions.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 py-8">
              No transactions yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentTransactions.slice(0, 6).map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {tx.description || tx.categoryName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {tx.categoryName} · {tx.paymentMethod} · {formatShortDate(tx.date)}
                      {tx.isFuture ? ' · Future' : ''}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {formatInr(tx.amountPaise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Group Outstanding Balances */}
        <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Group balances
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('groups')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Open
              </button>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">You owe</span>
                <span className={`font-mono tabular-nums font-semibold ${data.groupOverview.owedByYouPaise > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>
                  {formatInr(data.groupOverview.owedByYouPaise)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Owed to you</span>
                <span className={`font-mono tabular-nums font-semibold ${data.groupOverview.receivablePaise > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`}>
                  {formatInr(data.groupOverview.receivablePaise)}
                </span>
              </div>
              {data.groupOverview.pendingVerificationCount > 0 && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  {data.groupOverview.pendingVerificationCount} payment claim(s) awaiting verification
                </p>
              )}
            </div>

            {data.groupOverview.groups.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                {data.groupOverview.groups.slice(0, 4).map((g) => (
                  <div
                    key={g.id}
                    className={`flex items-center justify-between text-xs gap-2 rounded-lg px-2 py-1.5 border-l-2 ${
                      g.isSettled
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-500'
                        : 'bg-slate-50/70 dark:bg-slate-800/40'
                    }`}
                    style={!g.isSettled ? { borderLeftColor: g.color || '#059669' } : undefined}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: g.color || '#059669' }}
                        />
                        <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
                          {g.name}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 pl-3.5 block truncate">
                        {g.category || 'General'}
                        {g.isSettled ? ' · All settled' : ''}
                      </span>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-semibold whitespace-nowrap ${
                        g.isSettled
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : g.myNetBalancePaise < 0
                          ? 'text-red-600 dark:text-red-400'
                          : g.myNetBalancePaise > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {g.isSettled
                        ? 'Settled'
                        : `${g.myNetBalancePaise > 0 ? '+' : ''}${formatInr(g.myNetBalancePaise)}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('groups')}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {data.groupOverview.groupCount === 0 ? 'Create a group' : 'Manage groups'}
          </button>
        </div>
      </div>
    </div>
  );
}
