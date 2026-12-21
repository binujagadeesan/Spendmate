import {
  BudgetRecord,
  CategoryRecord,
  ExpenseRecord,
  ExpenseSplitRecord,
  GroupExpenseRecord,
  GroupMemberRecord,
  PaymentRecord,
} from '../types.ts';
import {
  daysInMonth,
  isFutureDate,
  monthFromDate,
  previousDayStr,
} from './dates.ts';
import { formatInrFromPaise } from './money.ts';

export interface DailyCumulativeRow {
  date: string;
  dayOfMonth: number;
  dailyTotalPaise: number;
  cumulativeTotalPaise: number;
  transactionCount: number;
  isFuture: boolean;
}

export interface CategoryBudgetSummary {
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  todaySpentPaise: number;
  monthSpentPaise: number;
  dailyLimitPaise: number | null;
  monthlyLimitPaise: number | null;
  dailyStatus: 'within' | 'over' | 'none';
  monthlyStatus: 'within' | 'over' | 'none';
  dailyExceededByPaise: number;
  monthlyExceededByPaise: number;
  dailyRemainingPaise: number | null;
  monthlyRemainingPaise: number | null;
  warningMessage: string | null;
}

/**
 * Compute daily totals and running cumulative totals from the start of the
 * selected month through each day. Future dates (date > todayStr) are strictly
 * excluded from cumulative sums and monthly totals.
 */
export function computeDailyCumulativeSeries(
  expenses: ExpenseRecord[],
  monthStr: string,
  todayStr: string
): {
  rows: DailyCumulativeRow[];
  monthlyTotalPaise: number;
  futureExcludedCount: number;
  futureExcludedPaise: number;
} {
  const dailyMap = new Map<string, { total: number; count: number }>();
  let futureExcludedCount = 0;
  let futureExcludedPaise = 0;

  for (const exp of expenses) {
    if (monthFromDate(exp.date) !== monthStr) continue;
    if (isFutureDate(exp.date, todayStr)) {
      futureExcludedCount += 1;
      futureExcludedPaise += exp.amountPaise;
      continue;
    }
    const existing = dailyMap.get(exp.date) || { total: 0, count: 0 };
    existing.total += exp.amountPaise;
    existing.count += 1;
    dailyMap.set(exp.date, existing);
  }

  const totalDays = daysInMonth(monthStr);
  const rows: DailyCumulativeRow[] = [];
  let running = 0;

  for (let day = 1; day <= totalDays; day += 1) {
    const date = `${monthStr}-${String(day).padStart(2, '0')}`;
    const isFuture = isFutureDate(date, todayStr);
    const entry = dailyMap.get(date);
    const dailyTotalPaise = isFuture ? 0 : entry?.total || 0;
    if (!isFuture) {
      running += dailyTotalPaise;
    }
    rows.push({
      date,
      dayOfMonth: day,
      dailyTotalPaise,
      cumulativeTotalPaise: isFuture ? running : running,
      transactionCount: isFuture ? 0 : entry?.count || 0,
      isFuture,
    });
  }

  return {
    rows,
    monthlyTotalPaise: running,
    futureExcludedCount,
    futureExcludedPaise,
  };
}

/**
 * Compute category-level daily and monthly budget summaries plus explicit
 * overspending warnings. Future-dated expenses are excluded.
 */
export function computeCategoryBudgetSummaries(
  categories: CategoryRecord[],
  budgets: BudgetRecord[],
  expenses: ExpenseRecord[],
  selectedDate: string,
  selectedMonth: string,
  todayStr: string
): CategoryBudgetSummary[] {
  const budgetByCat = new Map<string, BudgetRecord>();
  for (const b of budgets) {
    budgetByCat.set(b.categoryId, b);
  }

  const todayByCat = new Map<string, number>();
  const monthByCat = new Map<string, number>();

  for (const exp of expenses) {
    if (isFutureDate(exp.date, todayStr)) continue;
    if (exp.date === selectedDate) {
      todayByCat.set(exp.categoryId, (todayByCat.get(exp.categoryId) || 0) + exp.amountPaise);
    }
    if (monthFromDate(exp.date) === selectedMonth) {
      monthByCat.set(exp.categoryId, (monthByCat.get(exp.categoryId) || 0) + exp.amountPaise);
    }
  }

  return categories.map((cat) => {
    const budget = budgetByCat.get(cat.id);
    const todaySpentPaise = todayByCat.get(cat.id) || 0;
    const monthSpentPaise = monthByCat.get(cat.id) || 0;
    const dailyLimitPaise =
      budget?.dailyLimitPaise !== undefined && budget.dailyLimitPaise !== null && budget.dailyLimitPaise > 0
        ? budget.dailyLimitPaise
        : null;
    const monthlyLimitPaise =
      budget?.monthlyLimitPaise !== undefined && budget.monthlyLimitPaise !== null && budget.monthlyLimitPaise > 0
        ? budget.monthlyLimitPaise
        : null;

    const dailyExceededByPaise =
      dailyLimitPaise !== null ? Math.max(0, todaySpentPaise - dailyLimitPaise) : 0;
    const monthlyExceededByPaise =
      monthlyLimitPaise !== null ? Math.max(0, monthSpentPaise - monthlyLimitPaise) : 0;

    const dailyStatus: 'within' | 'over' | 'none' =
      dailyLimitPaise === null ? 'none' : todaySpentPaise > dailyLimitPaise ? 'over' : 'within';
    const monthlyStatus: 'within' | 'over' | 'none' =
      monthlyLimitPaise === null ? 'none' : monthSpentPaise > monthlyLimitPaise ? 'over' : 'within';

    let warningMessage: string | null = null;
    if (dailyExceededByPaise > 0 && monthlyExceededByPaise > 0) {
      warningMessage = `Daily limit exceeded by ${formatInrFromPaise(dailyExceededByPaise)} and monthly limit exceeded by ${formatInrFromPaise(monthlyExceededByPaise)}. Consider pausing non-essential ${cat.name.toLowerCase()} spending.`;
    } else if (dailyExceededByPaise > 0) {
      warningMessage = `${formatInrFromPaise(dailyExceededByPaise)} above your daily ${cat.name} budget. Consider reducing spending today.`;
    } else if (monthlyExceededByPaise > 0) {
      warningMessage = `${formatInrFromPaise(monthlyExceededByPaise)} above your monthly ${cat.name} budget. Consider cutting back for the rest of the month.`;
    }

    return {
      categoryId: cat.id,
      categoryName: cat.name,
      categoryColor: cat.color,
      todaySpentPaise,
      monthSpentPaise,
      dailyLimitPaise,
      monthlyLimitPaise,
      dailyStatus,
      monthlyStatus,
      dailyExceededByPaise,
      monthlyExceededByPaise,
      dailyRemainingPaise:
        dailyLimitPaise !== null ? dailyLimitPaise - todaySpentPaise : null,
      monthlyRemainingPaise:
        monthlyLimitPaise !== null ? monthlyLimitPaise - monthSpentPaise : null,
      warningMessage,
    };
  });
}

/**
 * Compute day-over-day comparison metrics for the dashboard.
 */
export function computeDailySnapshot(
  expenses: ExpenseRecord[],
  selectedDate: string,
  todayStr: string
) {
  const prevDate = previousDayStr(selectedDate);
  const selectedMonth = monthFromDate(selectedDate);

  let selectedDayPaise = 0;
  let previousDayPaise = 0;
  let cumulativeThroughSelectedPaise = 0;
  let todaySpentPaise = 0;

  for (const exp of expenses) {
    if (isFutureDate(exp.date, todayStr)) continue;
    if (exp.date === selectedDate) selectedDayPaise += exp.amountPaise;
    if (exp.date === prevDate) previousDayPaise += exp.amountPaise;
    if (exp.date === todayStr) todaySpentPaise += exp.amountPaise;
    if (monthFromDate(exp.date) === selectedMonth && exp.date <= selectedDate) {
      cumulativeThroughSelectedPaise += exp.amountPaise;
    }
  }

  return {
    selectedDate,
    previousDate: prevDate,
    selectedDayPaise,
    previousDayPaise,
    todaySpentPaise,
    cumulativeThroughSelectedPaise,
  };
}

export interface SettlementTransfer {
  fromMemberId: string;
  fromMemberName: string;
  toMemberId: string;
  toMemberName: string;
  amountPaise: number;
}

export interface GroupBalanceSummary {
  totalExpensePaise: number;
  totalOutstandingPaise: number;
  totalPendingVerificationPaise: number;
  settlementTransfers: SettlementTransfer[];
  members: Array<{
    memberId: string;
    name: string;
    email: string;
    role: 'admin' | 'member';
    totalPaidUpfrontPaise: number;
    totalOwnSharePaise: number;
    totalSettledPaidPaise: number;
    totalRepaidByMemberPaise: number;
    totalReceivedBackPaise: number;
    totalOwedPaise: number;
    totalReceivablePaise: number;
    netBalancePaise: number; // positive = gets back, negative = owes
    pendingVerificationPaise: number;
  }>;
}

export interface CategoryMonthlyComparisonRow {
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  previousPaise: number;
  currentPaise: number;
  diffPaise: number;
  changePercent: number | null;
  previousCount: number;
  currentCount: number;
  status: 'higher' | 'lower' | 'new' | 'dropped' | 'same';
}

export interface MonthlyComparisonSummary {
  previousMonth: string;
  currentMonth: string;
  previousTotalPaise: number;
  currentTotalPaise: number;
  diffPaise: number;
  changePercent: number | null;
  previousTxCount: number;
  currentTxCount: number;
  isPartialMonth: boolean;
  paceDay: number;
  sameDayPreviousPaise: number;
  sameDayCurrentPaise: number;
  sameDayDiffPaise: number;
  sameDayChangePercent: number | null;
  previousAvgDailyPaise: number;
  currentAvgDailyPaise: number;
  categories: CategoryMonthlyComparisonRow[];
}

function percentDelta(prev: number, curr: number): number | null {
  if (prev <= 0) return null;
  return Math.round(((curr - prev) / prev) * 1000) / 10;
}

/**
 * Compare expenses between a previous month and a current month, overall and
 * per category. Future-dated expenses (date > todayStr) are excluded.
 */
export function computeMonthlyComparison(
  categories: CategoryRecord[],
  expenses: ExpenseRecord[],
  currentMonth: string,
  previousMonth: string,
  todayStr: string
): MonthlyComparisonSummary {
  const todayMonth = monthFromDate(todayStr);
  const currDaysTotal = daysInMonth(currentMonth);
  const prevDaysTotal = daysInMonth(previousMonth);
  const isCurrentActiveMonth = currentMonth === todayMonth;
  const elapsedCurrDays = isCurrentActiveMonth
    ? Math.min(Number(todayStr.slice(8, 10)), currDaysTotal)
    : currDaysTotal;
  const isPartialMonth = isCurrentActiveMonth && elapsedCurrDays < currDaysTotal;
  const paceDay = isPartialMonth ? elapsedCurrDays : Math.max(currDaysTotal, prevDaysTotal);
  const prevCutoffDay = Math.min(paceDay, prevDaysTotal);
  const currCutoffDay = Math.min(paceDay, currDaysTotal);

  let previousTotalPaise = 0;
  let currentTotalPaise = 0;
  let previousTxCount = 0;
  let currentTxCount = 0;
  let sameDayPreviousPaise = 0;
  let sameDayCurrentPaise = 0;

  const prevByCat = new Map<string, { paise: number; count: number }>();
  const currByCat = new Map<string, { paise: number; count: number }>();

  for (const exp of expenses) {
    if (isFutureDate(exp.date, todayStr)) continue;
    const mKey = monthFromDate(exp.date);
    const day = Number(exp.date.slice(8, 10));

    if (mKey === previousMonth) {
      previousTotalPaise += exp.amountPaise;
      previousTxCount += 1;
      if (day <= prevCutoffDay) sameDayPreviousPaise += exp.amountPaise;
      const entry = prevByCat.get(exp.categoryId) || { paise: 0, count: 0 };
      entry.paise += exp.amountPaise;
      entry.count += 1;
      prevByCat.set(exp.categoryId, entry);
    } else if (mKey === currentMonth) {
      currentTotalPaise += exp.amountPaise;
      currentTxCount += 1;
      if (day <= currCutoffDay) sameDayCurrentPaise += exp.amountPaise;
      const entry = currByCat.get(exp.categoryId) || { paise: 0, count: 0 };
      entry.paise += exp.amountPaise;
      entry.count += 1;
      currByCat.set(exp.categoryId, entry);
    }
  }

  const catIds = new Set<string>([...prevByCat.keys(), ...currByCat.keys()]);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const rows: CategoryMonthlyComparisonRow[] = Array.from(catIds)
    .map((categoryId) => {
      const cat = catMap.get(categoryId);
      const prev = prevByCat.get(categoryId) || { paise: 0, count: 0 };
      const curr = currByCat.get(categoryId) || { paise: 0, count: 0 };
      const diffPaise = curr.paise - prev.paise;
      let status: CategoryMonthlyComparisonRow['status'] = 'same';
      if (prev.paise === 0 && curr.paise > 0) status = 'new';
      else if (curr.paise === 0 && prev.paise > 0) status = 'dropped';
      else if (diffPaise > 0) status = 'higher';
      else if (diffPaise < 0) status = 'lower';

      return {
        categoryId,
        categoryName: cat?.name || 'Others',
        categoryColor: cat?.color || '#64748B',
        previousPaise: prev.paise,
        currentPaise: curr.paise,
        diffPaise,
        changePercent: percentDelta(prev.paise, curr.paise),
        previousCount: prev.count,
        currentCount: curr.count,
        status,
      };
    })
    .sort((a, b) => Math.abs(b.diffPaise) - Math.abs(a.diffPaise) || b.currentPaise - a.currentPaise);

  const diffPaise = currentTotalPaise - previousTotalPaise;
  const sameDayDiffPaise = sameDayCurrentPaise - sameDayPreviousPaise;

  return {
    previousMonth,
    currentMonth,
    previousTotalPaise,
    currentTotalPaise,
    diffPaise,
    changePercent: percentDelta(previousTotalPaise, currentTotalPaise),
    previousTxCount,
    currentTxCount,
    isPartialMonth,
    paceDay: isPartialMonth ? elapsedCurrDays : currDaysTotal,
    sameDayPreviousPaise,
    sameDayCurrentPaise,
    sameDayDiffPaise,
    sameDayChangePercent: percentDelta(sameDayPreviousPaise, sameDayCurrentPaise),
    previousAvgDailyPaise: Math.round(previousTotalPaise / Math.max(1, prevDaysTotal)),
    currentAvgDailyPaise: Math.round(currentTotalPaise / Math.max(1, elapsedCurrDays)),
    categories: rows,
  };
}

/**
 * Derive all group balances solely from persisted GroupExpense, ExpenseSplit,
 * and verified Payment records. Pending verification claims do NOT reduce the
 * outstanding owed balance until verified.
 */
export function computeGroupSummary(
  members: GroupMemberRecord[],
  expenses: GroupExpenseRecord[],
  splits: ExpenseSplitRecord[],
  payments: PaymentRecord[]
): GroupBalanceSummary {
  const paidUpfront = new Map<string, number>();
  const ownShare = new Map<string, number>();
  const settledPaid = new Map<string, number>();
  const repaidByMember = new Map<string, number>();
  const receivedBack = new Map<string, number>();
  const owed = new Map<string, number>();
  const receivable = new Map<string, number>();
  const pendingByMember = new Map<string, number>();
  const pairTotals = new Map<string, { fromMemberId: string; toMemberId: string; amountPaise: number }>();

  const memberNameById = new Map(members.map((m) => [m.id, m.name]));
  const expenseById = new Map<string, GroupExpenseRecord>();
  let totalExpensePaise = 0;
  for (const exp of expenses) {
    expenseById.set(exp.id, exp);
    totalExpensePaise += exp.amountPaise;
    paidUpfront.set(exp.paidByMemberId, (paidUpfront.get(exp.paidByMemberId) || 0) + exp.amountPaise);
  }

  let totalOutstandingPaise = 0;
  let totalPendingVerificationPaise = 0;

  for (const split of splits) {
    const exp = expenseById.get(split.groupExpenseId);
    if (!exp) continue;
    ownShare.set(split.memberId, (ownShare.get(split.memberId) || 0) + split.sharePaise);

    // Payer's own share is automatically settled against what they paid upfront.
    if (split.memberId === exp.paidByMemberId) {
      settledPaid.set(split.memberId, (settledPaid.get(split.memberId) || 0) + split.sharePaise);
      continue;
    }

    const verifiedPaid = Math.min(split.sharePaise, split.verifiedPaidPaise);
    const remaining = Math.max(0, split.sharePaise - verifiedPaid);
    settledPaid.set(split.memberId, (settledPaid.get(split.memberId) || 0) + verifiedPaid);

    if (verifiedPaid > 0) {
      repaidByMember.set(split.memberId, (repaidByMember.get(split.memberId) || 0) + verifiedPaid);
      receivedBack.set(exp.paidByMemberId, (receivedBack.get(exp.paidByMemberId) || 0) + verifiedPaid);
    }

    if (remaining > 0) {
      owed.set(split.memberId, (owed.get(split.memberId) || 0) + remaining);
      receivable.set(exp.paidByMemberId, (receivable.get(exp.paidByMemberId) || 0) + remaining);
      totalOutstandingPaise += remaining;
      const pairKey = `${split.memberId}->${exp.paidByMemberId}`;
      const existingPair = pairTotals.get(pairKey) || {
        fromMemberId: split.memberId,
        toMemberId: exp.paidByMemberId,
        amountPaise: 0,
      };
      existingPair.amountPaise += remaining;
      pairTotals.set(pairKey, existingPair);
    }
  }

  for (const p of payments) {
    if (p.status === 'pending_verification') {
      totalPendingVerificationPaise += p.amountPaise;
      pendingByMember.set(p.fromMemberId, (pendingByMember.get(p.fromMemberId) || 0) + p.amountPaise);
    }
  }

  const settlementTransfers: SettlementTransfer[] = Array.from(pairTotals.values())
    .map((t) => ({
      fromMemberId: t.fromMemberId,
      fromMemberName: memberNameById.get(t.fromMemberId) || 'Unknown',
      toMemberId: t.toMemberId,
      toMemberName: memberNameById.get(t.toMemberId) || 'Unknown',
      amountPaise: t.amountPaise,
    }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  return {
    totalExpensePaise,
    totalOutstandingPaise,
    totalPendingVerificationPaise,
    settlementTransfers,
    members: members.map((m) => {
      const memberOwed = owed.get(m.id) || 0;
      const memberReceivable = receivable.get(m.id) || 0;
      return {
        memberId: m.id,
        name: m.name,
        email: m.email,
        role: m.role,
        totalPaidUpfrontPaise: paidUpfront.get(m.id) || 0,
        totalOwnSharePaise: ownShare.get(m.id) || 0,
        totalSettledPaidPaise: settledPaid.get(m.id) || 0,
        totalRepaidByMemberPaise: repaidByMember.get(m.id) || 0,
        totalReceivedBackPaise: receivedBack.get(m.id) || 0,
        totalOwedPaise: memberOwed,
        totalReceivablePaise: memberReceivable,
        netBalancePaise: memberReceivable - memberOwed,
        pendingVerificationPaise: pendingByMember.get(m.id) || 0,
      };
    }),
  };
}
