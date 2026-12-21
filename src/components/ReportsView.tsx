import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest, downloadReportFile } from '../api/client.ts';
import { MonthlyComparisonSummary } from '../types.ts';
import {
  formatInr,
  formatMonthLabel,
  formatMonthShort,
  formatShortDate,
  getCurrentMonthStr,
  getLocalTodayStr,
  shiftMonth,
} from '../utils/format.ts';

export type ReportType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'comparison'
  | 'yearly'
  | 'category'
  | 'group'
  | 'outstanding';

interface ReportGroupOption {
  id: string;
  name: string;
  category: string;
  color: string;
}

interface ReportGroupSummary {
  groupId: string;
  groupName: string;
  category: string;
  color: string;
  rowCount: number;
  totalSharePaise: number;
  totalRemainingPaise: number;
  isSettled: boolean;
}

interface ReportResponse {
  type: ReportType;
  startDate: string;
  endDate: string;
  totalPaise: number;
  summary?: {
    totalExpensePaise: number;
    totalRecoveredPaise: number;
    totalNetOutflowPaise: number;
    transactionCount: number;
  };
  groups?: ReportGroupOption[];
  groupSummaries?: ReportGroupSummary[];
  comparison?: MonthlyComparisonSummary;
  rows: Array<Record<string, any>>;
}

const REPORT_TYPES: Array<{ id: ReportType; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'comparison', label: 'Monthly comparison' },
  { id: 'yearly', label: 'Yearly revenue' },
  { id: 'category', label: 'Category' },
  { id: 'group', label: 'Group' },
  { id: 'outstanding', label: 'Outstanding' },
];

function defaultRangeFor(type: ReportType): { start: string; end: string } {
  const today = getLocalTodayStr();
  if (type === 'daily') return { start: today, end: today };
  if (type === 'weekly') {
    const dt = new Date();
    dt.setDate(dt.getDate() - 6);
    const start = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    return { start, end: today };
  }
  if (type === 'yearly') {
    return { start: `${today.slice(0, 4)}-01-01`, end: today };
  }
  return { start: `${getCurrentMonthStr()}-01`, end: today };
}

export function ReportsView({
  initialType = 'monthly',
  isDark = false,
  dataVersion = 0,
}: {
  initialType?: ReportType;
  isDark?: boolean;
  dataVersion?: number;
}) {
  const [type, setType] = useState<ReportType>(initialType);
  const [startDate, setStartDate] = useState(`${getCurrentMonthStr()}-01`);
  const [endDate, setEndDate] = useState(getLocalTodayStr());
  const [currentMonth, setCurrentMonth] = useState(getCurrentMonthStr());
  const [previousMonth, setPreviousMonth] = useState(shiftMonth(getCurrentMonthStr(), -1));
  const [groupCategoryFilter, setGroupCategoryFilter] = useState('');
  const [groupIdFilter, setGroupIdFilter] = useState('');
  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cacheRef = useRef<Map<string, ReportResponse>>(new Map());
  const lastVersionRef = useRef(dataVersion);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    setType(initialType);
  }, [initialType]);

  const buildQueryParams = useCallback(
    (includeFormat?: 'xlsx') => {
      const today = getLocalTodayStr();
      const params = new URLSearchParams({
        type,
        startDate,
        endDate,
        today,
      });
      if (type === 'comparison') {
        params.set('previousMonth', previousMonth);
        params.set('currentMonth', currentMonth);
      }
      if (type === 'group' || type === 'outstanding') {
        if (groupCategoryFilter) params.set('groupCategory', groupCategoryFilter);
        if (groupIdFilter) params.set('groupId', groupIdFilter);
      }
      if (includeFormat) params.set('format', includeFormat);
      return params.toString();
    },
    [type, startDate, endDate, previousMonth, currentMonth, groupCategoryFilter, groupIdFilter]
  );

  const loadReport = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    if (lastVersionRef.current !== dataVersion) {
      cacheRef.current.clear();
      lastVersionRef.current = dataVersion;
    }
    const qs = buildQueryParams();
    const cached = cacheRef.current.get(qs);
    if (cached) {
      setData(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await apiRequest<ReportResponse>(`/reports?${qs}`);
      cacheRef.current.set(qs, res);
      if (seq === reqSeqRef.current) {
        setData(res);
      }
    } catch (err) {
      if (!cached && seq === reqSeqRef.current) {
        setError((err as Error).message || 'Could not load report.');
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [buildQueryParams, dataVersion]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  function handleSelectType(next: ReportType) {
    setType(next);
    if (next !== 'group' && next !== 'outstanding') {
      setGroupCategoryFilter('');
      setGroupIdFilter('');
    }
    const range = defaultRangeFor(next);
    setStartDate(range.start);
    setEndDate(range.end);
  }

  async function handleExportExcel() {
    setExporting(true);
    setError(null);
    try {
      const filename =
        type === 'comparison'
          ? `spendmate-comparison-${previousMonth}-vs-${currentMonth}.xlsx`
          : `spendmate-${type}-report-${startDate}-to-${endDate}.xlsx`;
      await downloadReportFile(`/reports?${buildQueryParams('xlsx')}`, filename);
    } catch (err) {
      setError((err as Error).message || 'Could not export Excel report.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Reports
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Filter expense and settlement reports by date range and export to Excel.
          </p>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={handleExportExcel}
          className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          <span>{exporting ? 'Exporting...' : 'Export Excel'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl gap-0.5 w-fit">
          {REPORT_TYPES.map((rt) => (
            <button
              key={rt.id}
              type="button"
              onClick={() => handleSelectType(rt.id)}
              className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                type === rt.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {rt.label}
            </button>
          ))}
        </div>

        {type === 'comparison' ? (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              aria-label="Previous month"
              value={previousMonth}
              onChange={(e) => e.target.value && setPreviousMonth(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm"
            />
            <span className="text-xs text-slate-500">vs</span>
            <input
              type="month"
              aria-label="Current month"
              value={currentMonth}
              onChange={(e) => e.target.value && setCurrentMonth(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm"
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => e.target.value && setStartDate(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm"
            />
            <span className="text-xs text-slate-500">to</span>
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => e.target.value && setEndDate(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm"
            />
          </div>
        )}
      </div>

      {(type === 'group' || type === 'outstanding') && Array.isArray(data?.groups) && data.groups.length > 0 && (() => {
        const categories = Array.from(new Set(data.groups.map((g) => g.category || 'General'))).sort(
          (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })
        );
        const groupsInCategory = groupCategoryFilter
          ? data.groups.filter((g) => (g.category || 'General') === groupCategoryFilter)
          : data.groups;
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="report-group-category" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Category
                </label>
                <select
                  id="report-group-category"
                  value={groupCategoryFilter}
                  onChange={(e) => {
                    setGroupCategoryFilter(e.target.value);
                    setGroupIdFilter('');
                  }}
                  className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm"
                >
                  <option value="">All categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="report-group-id" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Group
                </label>
                <select
                  id="report-group-id"
                  value={groupIdFilter}
                  onChange={(e) => setGroupIdFilter(e.target.value)}
                  className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm"
                >
                  <option value="">All groups ({groupsInCategory.length})</option>
                  {groupsInCategory.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.category || 'General'})
                    </option>
                  ))}
                </select>
              </div>
              {(groupCategoryFilter || groupIdFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setGroupCategoryFilter('');
                    setGroupIdFilter('');
                  }}
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  Reset group filter
                </button>
              )}
            </div>

            {Array.isArray(data.groupSummaries) && data.groupSummaries.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.groupSummaries.map((gs) => (
                  <button
                    key={gs.groupId}
                    type="button"
                    onClick={() =>
                      setGroupIdFilter((prev) => (prev === gs.groupId ? '' : gs.groupId))
                    }
                    style={{ borderLeftColor: gs.isSettled ? '#059669' : gs.color || '#059669' }}
                    className={`text-left border border-l-4 rounded-xl p-3.5 space-y-2 transition-colors ${
                      gs.isSettled
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800'
                        : groupIdFilter === gs.groupId
                        ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-400 dark:border-slate-600'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: gs.color || '#059669' }}
                        />
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {gs.groupName}
                        </span>
                      </div>
                      {gs.isSettled && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-semibold whitespace-nowrap">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          All settled
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                        style={{
                          backgroundColor: `${gs.color || '#059669'}1A`,
                          color: gs.color || '#059669',
                        }}
                      >
                        {gs.category || 'General'}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {type === 'outstanding'
                          ? `${formatInr(gs.totalRemainingPaise)} due`
                          : formatInr(gs.totalSharePaise)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Report Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {REPORT_TYPES.find((t) => t.id === type)?.label} report
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {type === 'comparison'
                ? `${formatMonthLabel(previousMonth)} vs ${formatMonthLabel(currentMonth)}`
                : `${formatShortDate(startDate)} — ${formatShortDate(endDate)}`}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {type === 'outstanding'
                ? 'Total outstanding'
                : type === 'yearly'
                ? 'Total net outflow'
                : type === 'comparison'
                ? 'Month change'
                : 'Total amount'}
            </p>
            <p
              className={`font-mono tabular-nums text-lg font-semibold ${
                type === 'outstanding' && (data?.totalPaise || 0) > 0
                  ? 'text-red-600 dark:text-red-400'
                  : type === 'comparison' && data?.comparison
                  ? data.comparison.diffPaise > 0
                    ? 'text-red-600 dark:text-red-400'
                    : data.comparison.diffPaise < 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-white'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {type === 'yearly' && data?.summary
                ? formatInr(data.summary.totalNetOutflowPaise)
                : type === 'comparison' && data?.comparison
                ? `${data.comparison.diffPaise > 0 ? '+' : ''}${formatInr(data.comparison.diffPaise)}`
                : formatInr(data?.totalPaise || 0)}
            </p>
          </div>
        </div>

        {type === 'comparison' && data?.comparison && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
            <div className="px-5 py-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {formatMonthLabel(data.comparison.previousMonth)}
              </p>
              <p className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                {formatInr(data.comparison.previousTotalPaise)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {data.comparison.previousTxCount} transactions
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {formatMonthLabel(data.comparison.currentMonth)}
              </p>
              <p className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                {formatInr(data.comparison.currentTotalPaise)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {data.comparison.currentTxCount} transactions
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">Change (%)</p>
              <p
                className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${
                  data.comparison.diffPaise > 0
                    ? 'text-red-600 dark:text-red-400'
                    : data.comparison.diffPaise < 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {data.comparison.changePercent !== null
                  ? `${data.comparison.changePercent > 0 ? '+' : ''}${data.comparison.changePercent.toFixed(1)}%`
                  : data.comparison.currentTotalPaise > 0
                  ? 'New spend'
                  : '0.0%'}
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {data.comparison.isPartialMonth
                  ? `Day 1–${data.comparison.paceDay} pace`
                  : 'Avg per day'}
              </p>
              <p
                className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${
                  data.comparison.isPartialMonth
                    ? data.comparison.sameDayDiffPaise > 0
                      ? 'text-red-600 dark:text-red-400'
                      : data.comparison.sameDayDiffPaise < 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-white'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {data.comparison.isPartialMonth
                  ? `${formatInr(data.comparison.sameDayCurrentPaise)} vs ${formatInr(data.comparison.sameDayPreviousPaise)}`
                  : `${formatInr(data.comparison.currentAvgDailyPaise)} vs ${formatInr(data.comparison.previousAvgDailyPaise)}`}
              </p>
            </div>
          </div>
        )}

        {type === 'yearly' && data?.summary && (
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
            <div className="px-5 py-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">Yearly expenses</p>
              <p className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                {formatInr(data.summary.totalExpensePaise)}
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">Group recovered</p>
              <p className="font-mono tabular-nums text-base font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                {formatInr(data.summary.totalRecoveredPaise)}
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">Transactions</p>
              <p className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                {data.summary.transactionCount}
              </p>
            </div>
          </div>
        )}

        {type === 'yearly' && (
          <p className="px-5 py-2.5 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
            Summarizes monthly expenses and verified group payments received. SpendMate does not track separate income entries yet.
          </p>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading report...</div>
        ) : !data || data.type !== type || !Array.isArray(data.rows) ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading report...</div>
        ) : data.rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No records found for this date range.
          </div>
        ) : type === 'comparison' && data.comparison ? (
          <div className="space-y-4">
            <div className="px-5 pt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.comparison.categories.slice(0, 10).map((c) => ({
                    name: c.categoryName.length > 14 ? `${c.categoryName.slice(0, 13)}…` : c.categoryName,
                    fullName: c.categoryName,
                    previous: Math.round(c.previousPaise) / 100,
                    current: Math.round(c.currentPaise) / 100,
                  }))}
                  margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? '#1E293B' : '#E2E8F0'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${v}`}
                    width={58}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      borderColor: isDark ? '#334155' : '#E2E8F0',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: isDark ? '#F1F5F9' : '#0F172A',
                    }}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                    formatter={(value: unknown, name: unknown) => [
                      `₹${Number(value).toLocaleString('en-IN')}`,
                      name === 'previous'
                        ? formatMonthShort(data.comparison!.previousMonth)
                        : formatMonthShort(data.comparison!.currentMonth),
                    ]}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '12px' }}
                    formatter={(value) =>
                      value === 'previous'
                        ? formatMonthShort(data.comparison!.previousMonth)
                        : formatMonthShort(data.comparison!.currentMonth)
                    }
                  />
                  <Bar
                    dataKey="previous"
                    fill={isDark ? '#475569' : '#94A3B8'}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={30}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="current"
                    fill="#059669"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={30}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Category</th>
                    <th className="py-3 px-4 text-right">
                      {formatMonthShort(data.comparison.previousMonth)}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {formatMonthShort(data.comparison.currentMonth)}
                    </th>
                    <th className="py-3 px-4 text-right">Difference</th>
                    <th className="py-3 px-4 text-right">Change</th>
                    <th className="py-3 px-5">Trend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.comparison.categories.map((c) => {
                    const higher = c.diffPaise > 0;
                    const lower = c.diffPaise < 0;
                    return (
                      <tr key={c.categoryId}>
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: c.categoryColor }}
                            />
                            <span className="font-medium text-slate-900 dark:text-white">
                              {c.categoryName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {formatInr(c.previousPaise)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                          {formatInr(c.currentPaise)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                            higher
                              ? 'text-red-600 dark:text-red-400'
                              : lower
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {c.diffPaise > 0 ? `+${formatInr(c.diffPaise)}` : formatInr(c.diffPaise)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                          {c.changePercent !== null
                            ? `${c.changePercent > 0 ? '+' : ''}${c.changePercent.toFixed(1)}%`
                            : c.status === 'new'
                            ? 'New'
                            : '-'}
                        </td>
                        <td className="py-3 px-5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                              c.status === 'higher' || c.status === 'new'
                                ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                                : c.status === 'lower' || c.status === 'dropped'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {higher ? (
                              <TrendingUp className="h-3 w-3" />
                            ) : lower ? (
                              <TrendingDown className="h-3 w-3" />
                            ) : (
                              <Minus className="h-3 w-3" />
                            )}
                            <span>{c.status}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : type === 'yearly' ? (
          data.rows.some((r) => typeof r.month === 'string') ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Month</th>
                    <th className="py-3 px-4 text-right">Transactions</th>
                    <th className="py-3 px-4 text-right">Expenses</th>
                    <th className="py-3 px-4 text-right">Group recovered</th>
                    <th className="py-3 px-4 text-right">Net outflow</th>
                    <th className="py-3 px-5 text-right">Cumulative</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.rows.map((r, idx) => (
                    <tr key={r.month || idx}>
                      <td className="py-3 px-5 whitespace-nowrap font-medium text-slate-900 dark:text-white">
                        {formatMonthShort(r.month)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {r.transactionCount ?? 0}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                        {formatInr(r.expensePaise || 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatInr(r.recoveredPaise || 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                        {formatInr(r.netOutflowPaise || 0)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatInr(r.cumulativeExpensePaise || 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-amber-700 dark:text-amber-400">
              Backend needs a restart to load the yearly report format. Stop and re-run <code className="font-mono">npm run dev</code>, then refresh this page.
            </div>
          )
        ) : type === 'category' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Category</th>
                  <th className="py-3 px-4 text-right">Transactions</th>
                  <th className="py-3 px-4 text-right">Share</th>
                  <th className="py-3 px-5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.rows.map((r) => (
                  <tr key={r.name}>
                    <td className="py-3 px-5 font-medium text-slate-900 dark:text-white">{r.name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{r.count}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {data.totalPaise > 0 ? `${((r.totalPaise / data.totalPaise) * 100).toFixed(1)}%` : '0%'}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {formatInr(r.totalPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : type === 'group' || type === 'outstanding' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Group</th>
                  <th className="py-3 px-4">Expense</th>
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4 text-right">Share</th>
                  <th className="py-3 px-4 text-right">Remaining</th>
                  <th className="py-3 px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.rows.map((r, idx) => {
                  const rowSettled = r.status === 'paid' && (r.remainingPaise || 0) === 0;
                  const accent = r.groupColor || '#059669';
                  return (
                    <tr
                      key={`${r.groupId || r.groupName}-${r.expenseTitle}-${r.memberName}-${idx}`}
                      className={rowSettled ? 'bg-emerald-50/35 dark:bg-emerald-950/15' : ''}
                    >
                      <td className="py-3 px-5 whitespace-nowrap text-slate-600 dark:text-slate-400">{formatShortDate(r.date)}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: accent }}
                          />
                          <div>
                            <p className="font-medium text-slate-900 dark:text-white leading-tight">{r.groupName}</p>
                            {r.groupCategory && (
                              <span
                                className="inline-block mt-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded"
                                style={{ backgroundColor: `${accent}1A`, color: accent }}
                              >
                                {r.groupCategory}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{r.expenseTitle}</td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{r.memberName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatInr(r.sharePaise)}</td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${r.remainingPaise > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {formatInr(r.remainingPaise)}
                      </td>
                      <td className={`py-3 px-5 text-xs font-semibold capitalize whitespace-nowrap ${rowSettled ? 'text-emerald-700 dark:text-emerald-400' : r.status === 'pending_verification' ? 'text-amber-700 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'}`}>
                        {String(r.status).replace(/_/g, ' ')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-5 text-right">Cumulative</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-5 whitespace-nowrap text-slate-600 dark:text-slate-400">{formatShortDate(r.date)}</td>
                    <td className="py-3 px-4 text-slate-900 dark:text-white">{r.categoryName}</td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300 max-w-xs truncate">{r.description}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{r.paymentMethod}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">{formatInr(r.amountPaise)}</td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatInr(r.cumulativePaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
