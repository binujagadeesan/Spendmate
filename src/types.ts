export type PaymentMethod = 'Cash' | 'UPI' | 'Card';
export type GroupPaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
export type SplitStatus = 'unpaid' | 'pending_verification' | 'partial' | 'paid';
export type PaymentWorkflowStatus = 'pending_verification' | 'verified' | 'rejected';

export interface User {
  id: string;
  name: string;
  email: string;
  currency: string;
  theme: 'light' | 'dark';
  createdAt: string;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  color: string;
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
      memberCount: number;
      totalOutstandingPaise: number;
      myNetBalancePaise: number;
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
}

export interface GroupListItem {
  id: string;
  name: string;
  description: string;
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
    createdBy: string;
    inviteCode: string;
    createdAt: string;
  };
  currentMember: GroupMember;
  members: GroupMember[];
  summary: {
    totalExpensePaise: number;
    totalOutstandingPaise: number;
    totalPendingVerificationPaise: number;
    members: Array<{
      memberId: string;
      name: string;
      email: string;
      role: 'admin' | 'member';
      totalPaidUpfrontPaise: number;
      totalOwnSharePaise: number;
      totalSettledPaidPaise: number;
      totalOwedPaise: number;
      totalReceivablePaise: number;
      netBalancePaise: number;
      pendingVerificationPaise: number;
    }>;
  };
  expenses: GroupExpenseView[];
  payments: GroupPaymentView[];
}
