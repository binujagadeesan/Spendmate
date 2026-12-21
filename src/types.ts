export type PaymentMethod = 'Cash' | 'UPI' | 'Card';
export type GroupPaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
export type SplitStatus = 'unpaid' | 'pending_verification' | 'partial' | 'paid';
export type PaymentWorkflowStatus = 'pending_verification' | 'verified' | 'rejected';

export interface User {
  id: string;
  name: string;
  email: string;
  mobile?: string;
  currency: string;
  theme: 'light' | 'dark';
  createdAt: string;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  color: string;
  icon?: string;
  isDefault: boolean;
  createdAt: string;
}

export interface Expense {
  id: string;
  userId: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  amountPaise: number;
  date: string;
  description: string;
  paymentMethod: PaymentMethod;
  createdAt: string;
  updatedAt: string;
  isFuture?: boolean;
}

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

export const DEFAULT_GROUP_CATEGORIES: string[] = [
  'General',
  'Trip',
  'Food & Dining',
  'Roommates',
  'Event',
  'Office',
  'Shopping',
];

export const GROUP_COLORS: string[] = [
  '#059669', // emerald
  '#2563EB', // blue
  '#7C3AED', // violet
  '#EA580C', // orange
  '#E11D48', // rose
  '#0D9488', // teal
  '#CA8A04', // amber
  '#4F46E5', // indigo
];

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

export interface DashboardData {
  today: string;
  selectedDate: string;
  selectedMonth: string;
  snapshot: {
    selectedDate: string;
    previousDate: string;
    selectedDayPaise: number;
    previousDayPaise: number;
    todaySpentPaise: number;
    cumulativeThroughSelectedPaise: number;
  };
  monthlyTotalPaise: number;
  futureExcludedCount: number;
  futureExcludedPaise: number;
  totalMonthlyBudgetPaise: number;
  remainingMonthlyBudgetPaise: number | null;
  dailySeries: DailyCumulativeRow[];
  monthlyTrend: Array<{ month: string; totalPaise: number }>;
  monthlyComparison?: MonthlyComparisonSummary;
  categoryBreakdown: CategoryBudgetSummary[];
  overspendingAlerts: CategoryBudgetSummary[];
  recentTransactions: Expense[];
  groupOverview: {
    groupCount: number;
    owedByYouPaise: number;
    receivablePaise: number;
    pendingVerificationCount: number;
    groups: Array<{
      id: string;
      name: string;
      category: string;
      color: string;
      memberCount: number;
      expenseCount: number;
      totalOutstandingPaise: number;
      totalPendingVerificationPaise: number;
      myNetBalancePaise: number;
      isSettled: boolean;
    }>;
  };
}

export interface BudgetResponse {
  date: string;
  month: string;
  today: string;
  totalMonthlyBudgetPaise: number;
  totalMonthlySpentPaise: number;
  remainingMonthlyBudgetPaise: number | null;
  summaries: CategoryBudgetSummary[];
  alerts: CategoryBudgetSummary[];
}

export interface BootstrapResponse {
  user: User;
  dashboard: DashboardData;
  categories: Category[];
  expenses: Expense[];
  budgets: BudgetResponse;
  groups?: GroupListItem[];
}

export interface GroupListItem {
  id: string;
  name: string;
  description: string;
  category: string;
  color: string;
  createdBy: string;
  inviteCode: string;
  createdAt: string;
  memberCount: number;
  expenseCount: number;
  totalExpensePaise: number;
  totalOutstandingPaise: number;
  totalPendingVerificationPaise: number;
  myMemberId: string | null;
  myNetBalancePaise: number;
  myOwedPaise: number;
  myReceivablePaise: number;
  isSettled: boolean;
  canDelete: boolean;
}

export interface GroupMember {
  id: string;
  groupId: string;
  userId: string | null;
  name: string;
  email: string;
  role: 'admin' | 'member';
  joinedAt: string;
}

export interface GroupSplitView {
  id: string;
  groupId: string;
  groupExpenseId: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  sharePaise: number;
  verifiedPaidPaise: number;
  pendingClaimPaise: number;
  remainingPaise: number;
  isPayer: boolean;
  status: SplitStatus;
}

export interface GroupPaymentView {
  id: string;
  groupId: string;
  groupExpenseId: string;
  splitId: string;
  fromMemberId: string;
  toMemberId: string;
  fromMemberName: string;
  toMemberName: string;
  amountPaise: number;
  method: GroupPaymentMethod;
  referenceId: string;
  note: string;
  status: PaymentWorkflowStatus;
  verifiedAt: string | null;
  createdAt: string;
}

export interface GroupExpenseView {
  id: string;
  groupId: string;
  paidByMemberId: string;
  paidByName: string;
  title: string;
  description: string;
  amountPaise: number;
  date: string;
  splitType: 'equal' | 'custom';
  createdAt: string;
  splits: GroupSplitView[];
  payments: GroupPaymentView[];
}

export interface GroupDetail {
  group: {
    id: string;
    name: string;
    description: string;
    category: string;
    color: string;
    createdBy: string;
    inviteCode: string;
    createdAt: string;
  };
  canDelete: boolean;
  isSettled: boolean;
  currentMember: GroupMember;
  members: GroupMember[];
  summary: {
    totalExpensePaise: number;
    totalOutstandingPaise: number;
    totalPendingVerificationPaise: number;
    settlementTransfers?: Array<{
      fromMemberId: string;
      fromMemberName: string;
      toMemberId: string;
      toMemberName: string;
      amountPaise: number;
    }>;
    members: Array<{
      memberId: string;
      name: string;
      email: string;
      role: 'admin' | 'member';
      totalPaidUpfrontPaise: number;
      totalOwnSharePaise: number;
      totalSettledPaidPaise: number;
      totalRepaidByMemberPaise?: number;
      totalReceivedBackPaise?: number;
      totalOwedPaise: number;
      totalReceivablePaise: number;
      netBalancePaise: number;
      pendingVerificationPaise: number;
    }>;
  };
  expenses: GroupExpenseView[];
  payments: GroupPaymentView[];
}
