export type PaymentMethod = 'Cash' | 'UPI' | 'Card';
export type GroupPaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
export type SplitType = 'equal' | 'custom';
export type SplitStatus = 'unpaid' | 'pending_verification' | 'partial' | 'paid';
export type PaymentWorkflowStatus = 'pending_verification' | 'verified' | 'rejected';

export const DEFAULT_CATEGORIES: Array<{ name: string; color: string }> = [
  { name: 'Food', color: '#059669' },
  { name: 'Tea and Coffee', color: '#D97706' },
  { name: 'Fresh Juice', color: '#EA580C' },
  { name: 'Transportation', color: '#2563EB' },
  { name: 'Shopping', color: '#7C3AED' },
  { name: 'Entertainment', color: '#DB2777' },
  { name: 'Rent', color: '#0F766E' },
  { name: 'Electricity', color: '#CA8A04' },
  { name: 'Medical', color: '#DC2626' },
  { name: 'Credit card', color: '#4F46E5' },
  { name: 'GYM', color: '#0D9488' },
  { name: 'Hotel', color: '#E11D48' },
  { name: 'Others', color: '#64748B' },
];

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  mobile?: string;
  passwordHash: string;
  currency: string;
  theme: 'light' | 'dark';
  hiddenDefaultCategories?: string[];
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: string | null;
  createdAt: string;
}

export interface CategoryRecord {
  id: string;
  userId: string;
  name: string;
  color: string;
  icon?: string;
  isDefault: boolean;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  userId: string;
  categoryId: string;
  amountPaise: number;
  date: string; // YYYY-MM-DD local date
  description: string;
  paymentMethod: PaymentMethod;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetRecord {
  id: string;
  userId: string;
  categoryId: string;
  dailyLimitPaise: number | null;
  monthlyLimitPaise: number | null;
  updatedAt: string;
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

export function pickDefaultGroupColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return GROUP_COLORS[hash % GROUP_COLORS.length];
}

export interface GroupRecord {
  id: string;
  name: string;
  description: string;
  category: string;
  color: string;
  createdBy: string;
  inviteCode: string;
  createdAt: string;
}

export interface GroupMemberRecord {
  id: string;
  groupId: string;
  userId: string | null; // null if invited by name/email before registration
  name: string;
  email: string;
  role: 'admin' | 'member';
  joinedAt: string;
}

export interface GroupExpenseRecord {
  id: string;
  groupId: string;
  paidByMemberId: string;
  createdByUserId: string;
  title: string;
  description: string;
  amountPaise: number;
  date: string; // YYYY-MM-DD
  splitType: SplitType;
  createdAt: string;
}

export interface ExpenseSplitRecord {
  id: string;
  groupId: string;
  groupExpenseId: string;
  memberId: string;
  sharePaise: number;
  verifiedPaidPaise: number; // only verified payments reduce balance
  pendingClaimPaise: number; // awaiting verification
  status: SplitStatus;
}

export interface PaymentRecord {
  id: string;
  groupId: string;
  groupExpenseId: string;
  splitId: string;
  fromMemberId: string;
  toMemberId: string;
  amountPaise: number;
  method: GroupPaymentMethod;
  referenceId: string;
  note: string;
  status: PaymentWorkflowStatus;
  idempotencyKey: string;
  recordedByUserId: string;
  verifiedByUserId: string | null;
  verifiedAt: string | null;
  createdAt: string;
}
