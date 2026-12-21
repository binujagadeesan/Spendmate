import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router, Response } from 'express';
import { z } from 'zod';
import { UserModel } from '../models/index.ts';
import { isMongoConnected } from '../config/db.ts';
import { store } from '../data/store.ts';
import {
  AuthRequest,
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signToken,
} from '../middleware/auth.ts';
import {
  computeCategoryBudgetSummaries,
  computeDailyCumulativeSeries,
  computeDailySnapshot,
  computeGroupSummary,
  computeMonthlyComparison,
} from '../utils/calculations.ts';
import { buildCsv } from '../utils/csv.ts';
import { buildExcelBuffer } from '../utils/excel.ts';
import {
  addDaysStr,
  isFutureDate,
  isValidDateStr,
  isValidMonthStr,
  monthFromDate,
  resolveTodayStr,
  shiftMonthStr,
} from '../utils/dates.ts';
import { paiseToRupees, rupeesToPaise, splitEqualPaise } from '../utils/money.ts';
import { isValidMobileInput, looksLikeMobile, normalizeMobile } from '../utils/phone.ts';
import { isEmailConfigured, sendPasswordResetEmail } from '../utils/mailer.ts';
import { env } from '../config/env.ts';
import { adminRouter } from './admin.ts';

export const apiRouter = Router();

function safeUser(user: {
  id: string;
  name: string;
  email: string;
  mobile?: string;
  currency: string;
  theme: 'light' | 'dark';
  createdAt: string;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    mobile: user.mobile || '',
    currency: user.currency,
    theme: user.theme,
    createdAt: user.createdAt,
  };
}

function sendServerError(res: Response, label: string, err: unknown, fallbackMessage: string) {
  if ((err as Error)?.message === 'DATABASE_UNAVAILABLE') {
    res.status(503).json({
      error: 'Database is temporarily unavailable. Please try again in a moment.',
    });
    return;
  }
  console.error(label, (err as Error)?.message || err);
  res.status(500).json({ error: fallbackMessage });
}

function wrapAsync(
  label: string,
  fallbackMessage: string,
  fn: (req: AuthRequest, res: Response) => Promise<void>
) {
  return (req: AuthRequest, res: Response) => {
    fn(req, res).catch((err) => sendServerError(res, label, err, fallbackMessage));
  };
}

function buildBudgetPayload(
  categories: Awaited<ReturnType<typeof store.listCategories>>,
  budgets: Awaited<ReturnType<typeof store.listBudgets>>,
  expenses: Awaited<ReturnType<typeof store.listExpenses>>,
  selectedDate: string,
  selectedMonth: string,
  todayStr: string
) {
  const summaries = computeCategoryBudgetSummaries(
    categories,
    budgets,
    expenses,
    selectedDate,
    selectedMonth,
    todayStr
  );
  const totalMonthlyBudgetPaise = summaries.reduce(
    (sum, s) => sum + (s.monthlyLimitPaise || 0),
    0
  );
  const totalMonthlySpentPaise = summaries.reduce((sum, s) => sum + s.monthSpentPaise, 0);

  return {
    date: selectedDate,
    month: selectedMonth,
    today: todayStr,
    totalMonthlyBudgetPaise,
    totalMonthlySpentPaise,
    remainingMonthlyBudgetPaise:
      totalMonthlyBudgetPaise > 0 ? totalMonthlyBudgetPaise - totalMonthlySpentPaise : null,
    summaries,
    alerts: summaries.filter((s) => s.dailyStatus === 'over' || s.monthlyStatus === 'over'),
  };
}

async function buildEnrichedGroups(
  user: { id: string; email: string },
  groups: Awaited<ReturnType<typeof store.listGroupsForUser>>
) {
  const userEmailLower = user.email.toLowerCase();
  const groupDataMap = await store.listGroupsDataMap(groups.map((g) => g.id));

  let groupTotalOwedByYouPaise = 0;
  let groupTotalReceivablePaise = 0;
  let groupPendingVerificationCount = 0;

  const groupListItems = groups.map((g) => {
    const data = groupDataMap.get(g.id) || { members: [], expenses: [], splits: [], payments: [] };
    const summary = computeGroupSummary(data.members, data.expenses, data.splits, data.payments);
    const myMember = data.members.find(
      (m) => m.userId === user.id || (m.email && m.email.toLowerCase() === userEmailLower)
    );
    const myBalance = summary.members.find((m) => m.memberId === myMember?.id);
    if (myBalance) {
      groupTotalOwedByYouPaise += myBalance.totalOwedPaise;
      groupTotalReceivablePaise += myBalance.totalReceivablePaise;
    }
    groupPendingVerificationCount += data.payments.filter(
      (p) => p.status === 'pending_verification'
    ).length;
    const isSettled =
      data.expenses.length > 0 &&
      summary.totalOutstandingPaise === 0 &&
      summary.totalPendingVerificationPaise === 0;
    const canDelete = myMember?.role === 'admin' || g.createdBy === user.id;
    return {
      ...g,
      memberCount: data.members.length,
      expenseCount: data.expenses.length,
      totalExpensePaise: summary.totalExpensePaise,
      totalOutstandingPaise: summary.totalOutstandingPaise,
      totalPendingVerificationPaise: summary.totalPendingVerificationPaise,
      myMemberId: myMember?.id || null,
      myNetBalancePaise: myBalance?.netBalancePaise || 0,
      myOwedPaise: myBalance?.totalOwedPaise || 0,
      myReceivablePaise: myBalance?.totalReceivablePaise || 0,
      isSettled,
      canDelete,
    };
  });

  const groupSnapshots = groupListItems.map((g) => ({
    id: g.id,
    name: g.name,
    category: g.category,
    color: g.color,
    memberCount: g.memberCount,
    expenseCount: g.expenseCount,
    totalOutstandingPaise: g.totalOutstandingPaise,
    totalPendingVerificationPaise: g.totalPendingVerificationPaise,
    myNetBalancePaise: g.myNetBalancePaise,
    isSettled: g.isSettled,
  }));

  return {
    groupListItems,
    groupSnapshots,
    groupTotalOwedByYouPaise,
    groupTotalReceivablePaise,
    groupPendingVerificationCount,
  };
}

async function buildDashboardPayload(
  user: { id: string; email: string },
  categories: Awaited<ReturnType<typeof store.listCategories>>,
  expenses: Awaited<ReturnType<typeof store.listExpenses>>,
  groups: Awaited<ReturnType<typeof store.listGroupsForUser>>,
  budgetSummaries: ReturnType<typeof computeCategoryBudgetSummaries>,
  selectedDate: string,
  selectedMonth: string,
  todayStr: string
) {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const dailySeries = computeDailyCumulativeSeries(expenses, selectedMonth, todayStr);
  const snapshot = computeDailySnapshot(expenses, selectedDate, todayStr);
  const monthlyComparison = computeMonthlyComparison(
    categories,
    expenses,
    selectedMonth,
    shiftMonthStr(selectedMonth, -1),
    todayStr
  );

  const totalMonthlyBudgetPaise = budgetSummaries.reduce(
    (sum, s) => sum + (s.monthlyLimitPaise || 0),
    0
  );

  // Build last 6 months trend (excluding future expenses)
  const monthlyTrendMap = new Map<string, number>();
  const [yNow, mNow] = selectedMonth.split('-').map(Number);
  const trendMonths: string[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(yNow, mNow - 1 - i, 1));
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    trendMonths.push(key);
    monthlyTrendMap.set(key, 0);
  }
  for (const exp of expenses) {
    if (isFutureDate(exp.date, todayStr)) continue;
    const mKey = monthFromDate(exp.date);
    if (monthlyTrendMap.has(mKey)) {
      monthlyTrendMap.set(mKey, (monthlyTrendMap.get(mKey) || 0) + exp.amountPaise);
    }
  }

  // Batched group overview (4 queries total instead of 4 * N)
  const {
    groupListItems,
    groupSnapshots,
    groupTotalOwedByYouPaise,
    groupTotalReceivablePaise,
    groupPendingVerificationCount,
  } = await buildEnrichedGroups(user, groups);

  const recentTransactions = expenses.slice(0, 8).map((e) => ({
    ...e,
    categoryName: categoryMap.get(e.categoryId)?.name || 'Others',
    categoryColor: categoryMap.get(e.categoryId)?.color || '#64748B',
    isFuture: isFutureDate(e.date, todayStr),
  }));

  return {
    dashboard: {
      today: todayStr,
      selectedDate,
      selectedMonth,
      snapshot,
      monthlyTotalPaise: dailySeries.monthlyTotalPaise,
      futureExcludedCount: dailySeries.futureExcludedCount,
      futureExcludedPaise: dailySeries.futureExcludedPaise,
      totalMonthlyBudgetPaise,
      remainingMonthlyBudgetPaise:
        totalMonthlyBudgetPaise > 0
          ? totalMonthlyBudgetPaise - dailySeries.monthlyTotalPaise
          : null,
      dailySeries: dailySeries.rows,
      monthlyTrend: trendMonths.map((month) => ({
        month,
        totalPaise: monthlyTrendMap.get(month) || 0,
      })),
      monthlyComparison,
      categoryBreakdown: budgetSummaries
        .filter((s) => s.monthSpentPaise > 0)
        .sort((a, b) => b.monthSpentPaise - a.monthSpentPaise),
      overspendingAlerts: budgetSummaries.filter(
        (s) => s.dailyStatus === 'over' || s.monthlyStatus === 'over'
      ),
      recentTransactions,
      groupOverview: {
        groupCount: groups.length,
        owedByYouPaise: groupTotalOwedByYouPaise,
        receivablePaise: groupTotalReceivablePaise,
        pendingVerificationCount: groupPendingVerificationCount,
        groups: groupSnapshots,
      },
    },
    groups: groupListItems,
  };
}

// ---------- HEALTH ----------
apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    storage: isMongoConnected() ? 'mongodb' : 'local_persistent_store',
  });
});

// ---------- AUTH ----------
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  email: z.string().trim().email('Enter a valid email address.').max(160),
  mobile: z
    .string()
    .trim()
    .max(20, 'Enter a valid mobile number.')
    .refine(isValidMobileInput, 'Enter a valid mobile number (10–15 digits).')
    .optional(),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

apiRouter.post('/auth/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
      return;
    }
    const existing = await store.findUserByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const normalizedMobile = parsed.data.mobile ? normalizeMobile(parsed.data.mobile) : '';
    if (normalizedMobile) {
      const mobileOwner = await store.findUserByMobile(normalizedMobile);
      if (mobileOwner) {
        res.status(409).json({ error: 'An account with this mobile number already exists.' });
        return;
      }
    }
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const user = await store.createUser({
      name: parsed.data.name,
      email: parsed.data.email,
      mobile: normalizedMobile,
      passwordHash,
    });
    const token = signToken(user.id);
    setSessionCookie(req, res, token);
    res.status(201).json({ token, user: safeUser(user) });
  } catch (err) {
    sendServerError(res, '[auth/register]', err, 'Could not create account. Please try again.');
  }
});

const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).max(160).optional(),
    email: z.string().trim().max(160).optional(),
    mobile: z.string().trim().max(20).optional(),
    password: z.string().min(1, 'Password is required.'),
  })
  .refine((d) => Boolean((d.identifier || d.email || d.mobile || '').trim()), {
    message: 'Enter your email address or mobile number.',
  });

apiRouter.post('/auth/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
      return;
    }
    const emailVal = (parsed.data.email || '').trim();
    const mobileVal = (parsed.data.mobile || '').trim();
    const identifierVal = (parsed.data.identifier || '').trim();
    let user = null;
    if (emailVal && mobileVal) {
      if (!z.string().email().safeParse(emailVal).success) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      if (!isValidMobileInput(mobileVal)) {
        res.status(400).json({ error: 'Enter a valid mobile number (10–15 digits).' });
        return;
      }
      const byEmail = await store.findUserByEmail(emailVal);
      const byMobile = await store.findUserByMobile(mobileVal);
      if (!byEmail || !byMobile || byEmail.id !== byMobile.id) {
        res.status(401).json({ error: 'Invalid email, mobile number, or password.' });
        return;
      }
      user = byEmail;
    } else {
      const loginId = identifierVal || mobileVal || emailVal;
      if (looksLikeMobile(loginId)) {
        user = await store.findUserByMobile(loginId);
      } else if (z.string().email().safeParse(loginId).success) {
        user = await store.findUserByEmail(loginId);
      } else {
        res.status(400).json({ error: 'Enter a valid email address or mobile number.' });
        return;
      }
    }
    if (!user) {
      res.status(401).json({ error: 'Invalid email/mobile number or password.' });
      return;
    }
    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email/mobile number or password.' });
      return;
    }
    if (isMongoConnected()) {
      const todayKey = new Date().toISOString().slice(0, 10);
      UserModel.updateOne(
        { _id: user.id },
        { $set: { lastLoginAt: new Date() }, $addToSet: { loginDates: todayKey } }
      ).catch(() => {});
    }
    const token = signToken(user.id);
    setSessionCookie(req, res, token);
    res.json({ token, user: safeUser(user) });
  } catch (err) {
    sendServerError(res, '[auth/login]', err, 'Sign in failed. Please try again.');
  }
});

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

apiRouter.post('/auth/forgot-password', async (req, res) => {
  try {
    const parsed = forgotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const user = await store.findUserByEmail(parsed.data.email);
    let emailSent = false;
    if (user) {
      // Hash a cryptographically random reset token; never expose the raw token in API responses.
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      await store.updateUser(user.id, {
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: expiresAt,
      });

      if (isEmailConfigured()) {
        const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
        const host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
        const baseUrl = env.appUrl || (host ? `${proto}://${host}` : 'https://spendmate-teal.vercel.app');
        const resetUrl = `${baseUrl.replace(/\/$/, '')}/?resetToken=${encodeURIComponent(rawToken)}`;
        try {
          emailSent = await sendPasswordResetEmail({
            to: user.email,
            name: user.name,
            resetUrl,
          });
        } catch (mailErr) {
          console.error('[auth/forgot-password] Email send failed:', (mailErr as Error)?.message || mailErr);
        }
      }
    }
    res.json({
      message: isEmailConfigured()
        ? 'If an account exists for that email address, a password reset link has been sent. Please check your inbox (and spam folder).'
        : 'If an account exists for that email address, a password reset request has been recorded. Email delivery requires SMTP_USER and SMTP_PASS configured in Vercel.',
      emailConfigured: isEmailConfigured(),
      ...(emailSent ? { sent: true } : {}),
    });
  } catch (err) {
    console.error('[auth/forgot-password]', err);
    res.status(500).json({ error: 'Could not process reset request.' });
  }
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Invalid reset token.'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

apiRouter.post('/auth/reset-password', async (req, res) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
      return;
    }
    const tokenHash = crypto.createHash('sha256').update(parsed.data.token).digest('hex');
    const user = await store.findUserByResetTokenHash(tokenHash);
    if (!user || !user.resetTokenExpiresAt || new Date(user.resetTokenExpiresAt).getTime() < Date.now()) {
      res.status(400).json({ error: 'Reset token is invalid or has expired.' });
      return;
    }
    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await store.updateUser(user.id, {
      passwordHash,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
    });
    res.json({ message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    sendServerError(res, '[auth/reset-password]', err, 'Could not reset password.');
  }
});

apiRouter.post('/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// ---------- ADMIN (independent auth via ADMIN_KEY) ----------
apiRouter.use('/admin', adminRouter);

// ---------- PROTECTED ROUTES ----------
apiRouter.use(requireAuth);

apiRouter.get('/auth/me', async (req: AuthRequest, res: Response) => {
  try {
    const user = await store.findUserById(req.userId!);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: safeUser(user) });
  } catch (err) {
    sendServerError(res, '[SpendMate] GET /auth/me failed:', err, 'Could not load account.');
  }
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  mobile: z
    .string()
    .trim()
    .max(20, 'Enter a valid mobile number.')
    .refine(isValidMobileInput, 'Enter a valid mobile number (10–15 digits).')
    .optional(),
  theme: z.enum(['light', 'dark']).optional(),
});

apiRouter.patch(
  '/auth/me',
  wrapAsync('[SpendMate] PATCH /auth/me failed:', 'Could not update profile.', async (req, res) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
      return;
    }
    const patch: { name?: string; mobile?: string; theme?: 'light' | 'dark' } = {};
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.theme !== undefined) patch.theme = parsed.data.theme;
    if (parsed.data.mobile !== undefined) {
      const normalizedMobile = parsed.data.mobile ? normalizeMobile(parsed.data.mobile) : '';
      if (normalizedMobile) {
        const mobileOwner = await store.findUserByMobile(normalizedMobile);
        if (mobileOwner && mobileOwner.id !== req.userId!) {
          res.status(409).json({ error: 'This mobile number is already linked to another account.' });
          return;
        }
      }
      patch.mobile = normalizedMobile;
    }
    const updated = await store.updateUser(req.userId!, patch);
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: safeUser(updated) });
  })
);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
});

apiRouter.post(
  '/auth/change-password',
  wrapAsync('[SpendMate] POST /auth/change-password failed:', 'Could not change password.', async (req, res) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
      return;
    }
    const user = await store.findUserById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const valid = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
    if (!valid) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await store.updateUser(user.id, { passwordHash });
    res.json({ message: 'Password updated successfully.' });
  })
);

// ---------- CATEGORIES ----------
apiRouter.get('/categories', async (req: AuthRequest, res: Response) => {
  try {
    const categories = await store.listCategories(req.userId!);
    res.json({ categories });
  } catch (err) {
    sendServerError(res, '[SpendMate] GET /categories failed:', err, 'Could not load categories.');
  }
});

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters.').max(60),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Pick a valid hex color.').optional(),
  icon: z.string().trim().max(16).optional(),
});

apiRouter.post('/categories', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category.' });
      return;
    }
    const category = await store.createCategory(
      req.userId!,
      parsed.data.name,
      parsed.data.color || '#059669',
      parsed.data.icon || ''
    );
    res.status(201).json({ category });
  } catch (err: any) {
    if (err?.message === 'DUPLICATE_CATEGORY' || err?.code === 11000) {
      res.status(409).json({ error: 'A category with this name already exists.' });
      return;
    }
    sendServerError(res, '[SpendMate] POST /categories failed:', err, 'Could not create category.');
  }
});

const categoryUpdateSchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters.').max(60).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Pick a valid hex color.').optional(),
  icon: z.string().trim().max(16).optional(),
});

apiRouter.patch('/categories/:id', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = categoryUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category update.' });
      return;
    }
    const updated = await store.updateCategory(req.userId!, String(req.params.id), parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    res.json({ category: updated });
  } catch (err: any) {
    if (err?.message === 'DUPLICATE_CATEGORY' || err?.code === 11000) {
      res.status(409).json({ error: 'A category with this name already exists.' });
      return;
    }
    sendServerError(res, '[SpendMate] PATCH /categories/:id failed:', err, 'Could not update category.');
  }
});

apiRouter.delete(
  '/categories/:id',
  wrapAsync('[SpendMate] DELETE /categories/:id failed:', 'Could not delete category.', async (req, res) => {
    const result = await store.deleteCategory(req.userId!, String(req.params.id));
    if (result === 'not_found') {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    if (result === 'default') {
      res.status(400).json({ error: 'Default categories cannot be deleted.' });
      return;
    }
    if (result === 'in_use') {
      res.status(409).json({ error: 'Cannot delete a category that has recorded expenses.' });
      return;
    }
    res.json({ ok: true });
  })
);

// ---------- EXPENSES ----------
apiRouter.get(
  '/expenses',
  wrapAsync('[SpendMate] GET /expenses failed:', 'Could not load expenses.', async (req, res) => {
    const [expenses, categories] = await Promise.all([
      store.listExpenses(req.userId!),
      store.listCategories(req.userId!),
    ]);
    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const monthFilter = typeof req.query.month === 'string' && isValidMonthStr(req.query.month) ? req.query.month : null;
    const dateFilter = typeof req.query.date === 'string' && isValidDateStr(req.query.date) ? req.query.date : null;
    const categoryFilter = typeof req.query.categoryId === 'string' ? req.query.categoryId : null;
    const methodFilter = typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod : null;

    const filtered = expenses.filter((e) => {
      if (monthFilter && monthFromDate(e.date) !== monthFilter) return false;
      if (dateFilter && e.date !== dateFilter) return false;
      if (categoryFilter && e.categoryId !== categoryFilter) return false;
      if (methodFilter && e.paymentMethod !== methodFilter) return false;
      return true;
    });

    res.json({
      expenses: filtered.map((e) => ({
        ...e,
        categoryName: categoryMap.get(e.categoryId)?.name || 'Others',
        categoryColor: categoryMap.get(e.categoryId)?.color || '#64748B',
      })),
    });
  })
);

const expenseSchema = z.object({
  categoryId: z.string().trim().min(1, 'Select a category.'),
  amountRupees: z.number().finite().positive('Amount must be greater than zero.').max(100000000),
  date: z.string().refine(isValidDateStr, 'Enter a valid date (YYYY-MM-DD).'),
  description: z.string().trim().max(240).default(''),
  paymentMethod: z.enum(['Cash', 'UPI', 'Card']),
});

apiRouter.post('/expenses', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = expenseSchema.safeParse({
      ...req.body,
      amountRupees: Number(req.body?.amountRupees),
    });
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid expense data.' });
      return;
    }
    const cat = await store.findCategoryById(req.userId!, parsed.data.categoryId);
    if (!cat) {
      console.warn(
        `[SpendMate] Category not found on POST /expenses (storage=${isMongoConnected() ? 'mongodb' : 'local'}, userId=${req.userId}, categoryId=${parsed.data.categoryId})`
      );
      res.status(404).json({ error: 'Selected category was not found.' });
      return;
    }
    const amountPaise = rupeesToPaise(parsed.data.amountRupees);
    if (amountPaise <= 0) {
      res.status(400).json({ error: 'Amount must be at least ₹0.01.' });
      return;
    }
    const expense = await store.createExpense(req.userId!, {
      categoryId: cat.id,
      amountPaise,
      date: parsed.data.date,
      description: parsed.data.description,
      paymentMethod: parsed.data.paymentMethod,
    });
    res.status(201).json({
      expense: {
        ...expense,
        categoryName: cat.name,
        categoryColor: cat.color,
      },
    });
  } catch (err) {
    sendServerError(res, '[SpendMate] POST /expenses failed:', err, 'Could not save expense.');
  }
});

const expenseUpdateSchema = expenseSchema.partial();

apiRouter.put(
  '/expenses/:id',
  wrapAsync('[SpendMate] PUT /expenses/:id failed:', 'Could not update expense.', async (req, res) => {
    const rawBody: Record<string, unknown> = { ...req.body };
    if (req.body?.amountRupees !== undefined) {
      rawBody.amountRupees = Number(req.body.amountRupees);
    }
    const parsed = expenseUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid expense update.' });
      return;
    }
    const patch: Record<string, unknown> = {};
    if (parsed.data.categoryId !== undefined) {
      const cat = await store.findCategoryById(req.userId!, parsed.data.categoryId);
      if (!cat) {
        res.status(404).json({ error: 'Selected category was not found.' });
        return;
      }
      patch.categoryId = cat.id;
    }
    if (parsed.data.amountRupees !== undefined) {
      const amountPaise = rupeesToPaise(parsed.data.amountRupees);
      if (amountPaise <= 0) {
        res.status(400).json({ error: 'Amount must be at least ₹0.01.' });
        return;
      }
      patch.amountPaise = amountPaise;
    }
    if (parsed.data.date !== undefined) patch.date = parsed.data.date;
    if (parsed.data.description !== undefined) patch.description = parsed.data.description;
    if (parsed.data.paymentMethod !== undefined) patch.paymentMethod = parsed.data.paymentMethod;

    const updated = await store.updateExpense(req.userId!, String(req.params.id), patch);
    if (!updated) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    const cat = await store.findCategoryById(req.userId!, updated.categoryId);
    res.json({
      expense: {
        ...updated,
        categoryName: cat?.name || 'Others',
        categoryColor: cat?.color || '#64748B',
      },
    });
  })
);

apiRouter.delete(
  '/expenses/:id',
  wrapAsync('[SpendMate] DELETE /expenses/:id failed:', 'Could not delete expense.', async (req, res) => {
    const deleted = await store.deleteExpense(req.userId!, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

// ---------- BUDGETS ----------
apiRouter.get(
  '/budgets',
  wrapAsync('[SpendMate] GET /budgets failed:', 'Could not load budgets.', async (req, res) => {
    const todayStr = resolveTodayStr(typeof req.query.today === 'string' ? req.query.today : undefined);
    const selectedDate =
      typeof req.query.date === 'string' && isValidDateStr(req.query.date)
        ? req.query.date
        : todayStr;
    const selectedMonth =
      typeof req.query.month === 'string' && isValidMonthStr(req.query.month)
        ? req.query.month
        : monthFromDate(selectedDate);

    const [categories, budgets, expenses] = await Promise.all([
      store.listCategories(req.userId!),
      store.listBudgets(req.userId!),
      store.listExpenses(req.userId!),
    ]);

    res.json(buildBudgetPayload(categories, budgets, expenses, selectedDate, selectedMonth, todayStr));
  })
);

const budgetUpsertSchema = z.object({
  categoryId: z.string().trim().min(1),
  dailyLimitRupees: z.number().finite().min(0).max(10000000).nullable().optional(),
  monthlyLimitRupees: z.number().finite().min(0).max(100000000).nullable().optional(),
});

apiRouter.put(
  '/budgets',
  wrapAsync('[SpendMate] PUT /budgets failed:', 'Could not save budget.', async (req, res) => {
    const parsed = budgetUpsertSchema.safeParse({
      categoryId: req.body?.categoryId,
      dailyLimitRupees:
        req.body?.dailyLimitRupees === null || req.body?.dailyLimitRupees === '' || req.body?.dailyLimitRupees === undefined
          ? null
          : Number(req.body.dailyLimitRupees),
      monthlyLimitRupees:
        req.body?.monthlyLimitRupees === null || req.body?.monthlyLimitRupees === '' || req.body?.monthlyLimitRupees === undefined
          ? null
          : Number(req.body.monthlyLimitRupees),
    });
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid budget values.' });
      return;
    }
    const cat = await store.findCategoryById(req.userId!, parsed.data.categoryId);
    if (!cat) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const dailyLimitPaise =
      parsed.data.dailyLimitRupees !== null && parsed.data.dailyLimitRupees !== undefined && parsed.data.dailyLimitRupees > 0
        ? rupeesToPaise(parsed.data.dailyLimitRupees)
        : null;
    const monthlyLimitPaise =
      parsed.data.monthlyLimitRupees !== null && parsed.data.monthlyLimitRupees !== undefined && parsed.data.monthlyLimitRupees > 0
        ? rupeesToPaise(parsed.data.monthlyLimitRupees)
        : null;

    const budget = await store.upsertBudget(req.userId!, cat.id, dailyLimitPaise, monthlyLimitPaise);
    res.json({ budget });
  })
);

// ---------- BOOTSTRAP (single-request initial load & refresh) ----------
apiRouter.get(
  '/bootstrap',
  wrapAsync('[SpendMate] GET /bootstrap failed:', 'Could not load SpendMate data.', async (req, res) => {
    const user = await store.findUserById(req.userId!);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    const todayStr = resolveTodayStr(typeof req.query.today === 'string' ? req.query.today : undefined);
    const selectedDate =
      typeof req.query.date === 'string' && isValidDateStr(req.query.date)
        ? req.query.date
        : todayStr;
    const selectedMonth =
      typeof req.query.month === 'string' && isValidMonthStr(req.query.month)
        ? req.query.month
        : monthFromDate(selectedDate);

    const [categories, budgets, expenses, groups] = await Promise.all([
      store.listCategories(req.userId!),
      store.listBudgets(req.userId!),
      store.listExpenses(req.userId!),
      store.listGroupsForUser(req.userId!, user.email),
    ]);

    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const budgetPayload = buildBudgetPayload(
      categories,
      budgets,
      expenses,
      selectedDate,
      selectedMonth,
      todayStr
    );
    const { dashboard: dashboardPayload, groups: groupListItems } = await buildDashboardPayload(
      user,
      categories,
      expenses,
      groups,
      budgetPayload.summaries,
      selectedDate,
      selectedMonth,
      todayStr
    );
    const monthExpenses = expenses
      .filter((e) => monthFromDate(e.date) === selectedMonth)
      .map((e) => ({
        ...e,
        categoryName: categoryMap.get(e.categoryId)?.name || 'Others',
        categoryColor: categoryMap.get(e.categoryId)?.color || '#64748B',
      }));

    res.json({
      user: safeUser(user),
      dashboard: dashboardPayload,
      categories,
      expenses: monthExpenses,
      budgets: budgetPayload,
      groups: groupListItems,
    });
  })
);

// ---------- DASHBOARD ----------
apiRouter.get(
  '/dashboard',
  wrapAsync('[SpendMate] GET /dashboard failed:', 'Could not load dashboard.', async (req, res) => {
    const user = await store.findUserById(req.userId!);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    const todayStr = resolveTodayStr(typeof req.query.today === 'string' ? req.query.today : undefined);
    const selectedDate =
      typeof req.query.date === 'string' && isValidDateStr(req.query.date)
        ? req.query.date
        : todayStr;
    const selectedMonth =
      typeof req.query.month === 'string' && isValidMonthStr(req.query.month)
        ? req.query.month
        : monthFromDate(selectedDate);

    const [categories, budgets, expenses, groups] = await Promise.all([
      store.listCategories(req.userId!),
      store.listBudgets(req.userId!),
      store.listExpenses(req.userId!),
      store.listGroupsForUser(req.userId!, user.email),
    ]);

    const budgetSummaries = computeCategoryBudgetSummaries(
      categories,
      budgets,
      expenses,
      selectedDate,
      selectedMonth,
      todayStr
    );

    const { dashboard: payload } = await buildDashboardPayload(
      user,
      categories,
      expenses,
      groups,
      budgetSummaries,
      selectedDate,
      selectedMonth,
      todayStr
    );

    res.json(payload);
  })
);

// ---------- GROUPS ----------
apiRouter.get('/groups', async (req: AuthRequest, res: Response) => {
  try {
    const user = await store.findUserById(req.userId!);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    const groups = await store.listGroupsForUser(user.id, user.email);
    const { groupListItems } = await buildEnrichedGroups(user, groups);
    res.json({ groups: groupListItems });
  } catch (err) {
    sendServerError(res, '[SpendMate] GET /groups failed:', err, 'Could not load groups.');
  }
});

const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Group name must be at least 2 characters.').max(80),
  description: z.string().trim().max(200).default(''),
  category: z.string().trim().min(1).max(40).default('General'),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Pick a valid color.').optional(),
});

apiRouter.post(
  '/groups',
  wrapAsync('[SpendMate] POST /groups failed:', 'Could not create group.', async (req, res) => {
    const user = await store.findUserById(req.userId!);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    const parsed = createGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group details.' });
      return;
    }
    const result = await store.createGroup(
      user,
      parsed.data.name,
      parsed.data.description,
      parsed.data.category,
      parsed.data.color
    );
    res.status(201).json(result);
  })
);

const updateGroupSchema = z.object({
  name: z.string().trim().min(2, 'Group name must be at least 2 characters.').max(80).optional(),
  description: z.string().trim().max(200).optional(),
  category: z.string().trim().min(1, 'Category is required.').max(40).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Pick a valid color.').optional(),
});

apiRouter.patch(
  '/groups/:groupId',
  wrapAsync('[SpendMate] PATCH /groups/:groupId failed:', 'Could not update group.', async (req, res) => {
    const ctx = await requireGroupMember(req, res, String(req.params.groupId));
    if (!ctx) return;
    if (ctx.member.role !== 'admin' && ctx.group.createdBy !== ctx.user.id) {
      res.status(403).json({ error: 'Only a group admin or creator can edit this group.' });
      return;
    }
    const parsed = updateGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group details.' });
      return;
    }
    const updated = await store.updateGroup(ctx.group.id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    res.json({ group: updated });
  })
);

apiRouter.delete(
  '/groups/:groupId',
  wrapAsync('[SpendMate] DELETE /groups/:groupId failed:', 'Could not delete group.', async (req, res) => {
    const ctx = await requireGroupMember(req, res, String(req.params.groupId));
    if (!ctx) return;
    if (ctx.member.role !== 'admin' && ctx.group.createdBy !== ctx.user.id) {
      res.status(403).json({ error: 'Only a group admin or creator can delete this group.' });
      return;
    }
    const deleted = await store.deleteGroup(ctx.group.id);
    if (!deleted) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

apiRouter.post(
  '/groups/join',
  wrapAsync('[SpendMate] POST /groups/join failed:', 'Could not join group.', async (req, res) => {
    const user = await store.findUserById(req.userId!);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    const code = typeof req.body?.inviteCode === 'string' ? req.body.inviteCode.trim().toUpperCase() : '';
    if (!code || code.length < 4) {
      res.status(400).json({ error: 'Enter a valid invite code.' });
      return;
    }
    const group = await store.findGroupByInviteCode(code);
    if (!group) {
      res.status(404).json({ error: 'No group found with that invite code.' });
      return;
    }
    const existing = await store.getGroupMemberForUser(group.id, user.id, user.email);
    if (existing) {
      res.json({ group, member: existing, alreadyMember: true });
      return;
    }
    const member = await store.addGroupMember(group.id, {
      name: user.name,
      email: user.email,
      userId: user.id,
      role: 'member',
    });
    res.status(201).json({ group, member, alreadyMember: false });
  })
);

async function requireGroupMember(req: AuthRequest, res: Response, groupId: string) {
  const user = await store.findUserById(req.userId!);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return null;
  }
  const group = await store.findGroupById(groupId);
  if (!group) {
    res.status(404).json({ error: 'Group not found.' });
    return null;
  }
  const member = await store.getGroupMemberForUser(groupId, user.id, user.email);
  if (!member) {
    res.status(403).json({ error: 'You are not a member of this group.' });
    return null;
  }
  return { user, group, member };
}

apiRouter.get('/groups/:groupId', async (req: AuthRequest, res: Response) => {
  try {
    const groupId = String(req.params.groupId);
    // Fetch user, group, and all group data in ONE parallel round-trip (vs 4 sequential RTTs).
    const [user, group, data] = await Promise.all([
      store.findUserById(req.userId!),
      store.findGroupById(groupId),
      store.listGroupData(groupId),
    ]);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    const userEmailLower = user.email.toLowerCase();
    const matchedMember = data.members.find(
      (m) => m.userId === user.id || (m.email && m.email.toLowerCase() === userEmailLower)
    );
    if (!matchedMember) {
      res.status(403).json({ error: 'You are not a member of this group.' });
      return;
    }
    // Link invited member asynchronously without adding latency to the response.
    if (!matchedMember.userId) {
      store.linkGroupMemberUserId(matchedMember.id, user.id).catch(() => {});
      matchedMember.userId = user.id;
    }
    const ctx = { user, group, member: matchedMember };

    const summary = computeGroupSummary(data.members, data.expenses, data.splits, data.payments);
    const memberMap = new Map(data.members.map((m) => [m.id, m]));
    const splitsByExp = new Map<string, typeof data.splits>();
    for (const s of data.splits) {
      const arr = splitsByExp.get(s.groupExpenseId) || [];
      arr.push(s);
      splitsByExp.set(s.groupExpenseId, arr);
    }
    const paymentsByExp = new Map<string, typeof data.payments>();
    for (const p of data.payments) {
      const arr = paymentsByExp.get(p.groupExpenseId) || [];
      arr.push(p);
      paymentsByExp.set(p.groupExpenseId, arr);
    }

    const isSettled =
      data.expenses.length > 0 &&
      summary.totalOutstandingPaise === 0 &&
      summary.totalPendingVerificationPaise === 0;
    const canDelete = ctx.member.role === 'admin' || ctx.group.createdBy === ctx.user.id;

    res.json({
      group: ctx.group,
      canDelete,
      isSettled,
      currentMember: ctx.member,
      members: data.members,
      summary,
      expenses: data.expenses.map((exp) => ({
        ...exp,
        paidByName: memberMap.get(exp.paidByMemberId)?.name || 'Unknown',
        splits: (splitsByExp.get(exp.id) || []).map((s) => ({
          ...s,
          memberName: memberMap.get(s.memberId)?.name || 'Unknown',
          memberEmail: memberMap.get(s.memberId)?.email || '',
          isPayer: s.memberId === exp.paidByMemberId,
          remainingPaise:
            s.memberId === exp.paidByMemberId
              ? 0
              : Math.max(0, s.sharePaise - s.verifiedPaidPaise),
        })),
        payments: (paymentsByExp.get(exp.id) || []).map((p) => ({
          ...p,
          fromMemberName: memberMap.get(p.fromMemberId)?.name || 'Unknown',
          toMemberName: memberMap.get(p.toMemberId)?.name || 'Unknown',
        })),
      })),
      payments: data.payments.map((p) => ({
        ...p,
        fromMemberName: memberMap.get(p.fromMemberId)?.name || 'Unknown',
        toMemberName: memberMap.get(p.toMemberId)?.name || 'Unknown',
      })),
    });
  } catch (err) {
    sendServerError(res, '[SpendMate] GET /groups/:groupId failed:', err, 'Could not load group details.');
  }
});

const addMemberSchema = z.object({
  name: z.string().trim().min(2, 'Member name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Enter a valid email address.').or(z.literal('')).default(''),
});

apiRouter.post(
  '/groups/:groupId/members',
  wrapAsync('[SpendMate] POST /groups/:groupId/members failed:', 'Could not add group member.', async (req, res) => {
    const ctx = await requireGroupMember(req, res, String(req.params.groupId));
    if (!ctx) return;
    const parsed = addMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid member details.' });
      return;
    }
    const existingMembers = await store.listGroupMembers(ctx.group.id);
    const emailLower = parsed.data.email.toLowerCase();
    if (
      emailLower &&
      existingMembers.some((m) => m.email && m.email.toLowerCase() === emailLower)
    ) {
      res.status(409).json({ error: 'A member with this email is already in the group.' });
      return;
    }
    const member = await store.addGroupMember(ctx.group.id, {
      name: parsed.data.name,
      email: parsed.data.email,
    });
    res.status(201).json({ member });
  })
);

const createGroupExpenseSchema = z.object({
  title: z.string().trim().min(2, 'Title is required.').max(100),
  description: z.string().trim().max(240).default(''),
  amountRupees: z.number().finite().positive('Amount must be greater than zero.').max(100000000),
  date: z.string().refine(isValidDateStr, 'Enter a valid date (YYYY-MM-DD).'),
  paidByMemberId: z.string().trim().min(1, 'Select who paid.'),
  splitType: z.enum(['equal', 'custom']),
  participantMemberIds: z.array(z.string().trim().min(1)).min(1, 'Select at least one member.'),
  customShares: z
    .array(
      z.object({
        memberId: z.string().trim().min(1),
        amountRupees: z.number().finite().min(0),
      })
    )
    .optional(),
});

apiRouter.post(
  '/groups/:groupId/expenses',
  wrapAsync('[SpendMate] POST /groups/:groupId/expenses failed:', 'Could not add shared bill.', async (req, res) => {
    const ctx = await requireGroupMember(req, res, String(req.params.groupId));
    if (!ctx) return;
    const parsed = createGroupExpenseSchema.safeParse({
      ...req.body,
      amountRupees: Number(req.body?.amountRupees),
      customShares: Array.isArray(req.body?.customShares)
        ? req.body.customShares.map((s: any) => ({
            memberId: s?.memberId,
            amountRupees: Number(s?.amountRupees),
          }))
        : undefined,
    });
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group expense.' });
      return;
    }

    const members = await store.listGroupMembers(ctx.group.id);
    const validMemberIds = new Set(members.map((m) => m.id));
    if (!validMemberIds.has(parsed.data.paidByMemberId)) {
      res.status(400).json({ error: 'Selected payer is not a member of this group.' });
      return;
    }

    const uniqueParticipants = Array.from(new Set(parsed.data.participantMemberIds));
    for (const id of uniqueParticipants) {
      if (!validMemberIds.has(id)) {
        res.status(400).json({ error: 'Every split participant must belong to this group.' });
        return;
      }
    }

    const totalPaise = rupeesToPaise(parsed.data.amountRupees);
    let splitsInput: Array<{ memberId: string; sharePaise: number }>;

    if (parsed.data.splitType === 'equal') {
      const shares = splitEqualPaise(totalPaise, uniqueParticipants.length);
      splitsInput = uniqueParticipants.map((memberId, idx) => ({
        memberId,
        sharePaise: shares[idx],
      }));
    } else {
      if (!parsed.data.customShares || parsed.data.customShares.length === 0) {
        res.status(400).json({ error: 'Enter custom share amounts for each participant.' });
        return;
      }
      splitsInput = parsed.data.customShares
        .filter((s) => validMemberIds.has(s.memberId))
        .map((s) => ({
          memberId: s.memberId,
          sharePaise: rupeesToPaise(s.amountRupees),
        }));
      const sum = splitsInput.reduce((acc, s) => acc + s.sharePaise, 0);
      if (sum !== totalPaise) {
        res.status(400).json({
          error: `Custom shares (₹${paiseToRupees(sum).toFixed(2)}) must equal the total bill (₹${paiseToRupees(totalPaise).toFixed(2)}).`,
        });
        return;
      }
    }

    const result = await store.createGroupExpenseWithSplits(
      {
        groupId: ctx.group.id,
        paidByMemberId: parsed.data.paidByMemberId,
        createdByUserId: ctx.user.id,
        title: parsed.data.title,
        description: parsed.data.description,
        amountPaise: totalPaise,
        date: parsed.data.date,
        splitType: parsed.data.splitType,
      },
      splitsInput
    );

    res.status(201).json(result);
  })
);

apiRouter.put('/groups/:groupId/expenses/:expenseId', async (req: AuthRequest, res: Response) => {
  try {
    const ctx = await requireGroupMember(req, res, String(req.params.groupId));
    if (!ctx) return;

    const expenseId = String(req.params.expenseId);
    const existing = await store.findGroupExpenseById(ctx.group.id, expenseId);
    if (!existing) {
      res.status(404).json({ error: 'Shared bill not found.' });
      return;
    }

    const canEdit =
      ctx.member.role === 'admin' ||
      existing.createdByUserId === ctx.user.id ||
      existing.paidByMemberId === ctx.member.id;
    if (!canEdit) {
      res.status(403).json({ error: 'Only the bill payer, creator, or a group admin can edit this bill.' });
      return;
    }

    const parsed = createGroupExpenseSchema.safeParse({
      ...req.body,
      amountRupees: Number(req.body?.amountRupees),
      customShares: Array.isArray(req.body?.customShares)
        ? req.body.customShares.map((s: any) => ({
            memberId: s?.memberId,
            amountRupees: Number(s?.amountRupees),
          }))
        : undefined,
    });
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group expense.' });
      return;
    }

    const data = await store.listGroupData(ctx.group.id);
    const validMemberIds = new Set(data.members.map((m) => m.id));
    if (!validMemberIds.has(parsed.data.paidByMemberId)) {
      res.status(400).json({ error: 'Selected payer is not a member of this group.' });
      return;
    }

    const uniqueParticipants = Array.from(new Set(parsed.data.participantMemberIds));
    for (const id of uniqueParticipants) {
      if (!validMemberIds.has(id)) {
        res.status(400).json({ error: 'Every split participant must belong to this group.' });
        return;
      }
    }

    const totalPaise = rupeesToPaise(parsed.data.amountRupees);
    let splitsInput: Array<{ memberId: string; sharePaise: number }>;

    if (parsed.data.splitType === 'equal') {
      const shares = splitEqualPaise(totalPaise, uniqueParticipants.length);
      splitsInput = uniqueParticipants.map((memberId, idx) => ({
        memberId,
        sharePaise: shares[idx],
      }));
    } else {
      if (!parsed.data.customShares || parsed.data.customShares.length === 0) {
        res.status(400).json({ error: 'Enter custom share amounts for each participant.' });
        return;
      }
      splitsInput = parsed.data.customShares
        .filter((s) => validMemberIds.has(s.memberId))
        .map((s) => ({
          memberId: s.memberId,
          sharePaise: rupeesToPaise(s.amountRupees),
        }));
      const sum = splitsInput.reduce((acc, s) => acc + s.sharePaise, 0);
      if (sum !== totalPaise) {
        res.status(400).json({
          error: `Custom shares (₹${paiseToRupees(sum).toFixed(2)}) must equal the total bill (₹${paiseToRupees(totalPaise).toFixed(2)}).`,
        });
        return;
      }
    }

    const existingSplits = data.splits.filter((s) => s.groupExpenseId === existing.id);
    const hasActivePayments = data.payments.some(
      (p) =>
        p.groupExpenseId === existing.id &&
        (p.status === 'verified' || p.status === 'pending_verification')
    );

    const existingSignature = existingSplits
      .map((s) => `${s.memberId}:${s.sharePaise}`)
      .sort()
      .join('|');
    const nextSignature = splitsInput
      .map((s) => `${s.memberId}:${s.sharePaise}`)
      .sort()
      .join('|');

    const splitsOrPayerChanged =
      existing.paidByMemberId !== parsed.data.paidByMemberId ||
      existing.amountPaise !== totalPaise ||
      existing.splitType !== parsed.data.splitType ||
      existingSignature !== nextSignature;

    if (hasActivePayments && splitsOrPayerChanged) {
      res.status(409).json({
        error: 'Cannot change payer, amount, or split shares after payments have been recorded on this bill.',
      });
      return;
    }

    const result = await store.updateGroupExpenseWithSplits(
      ctx.group.id,
      existing.id,
      {
        paidByMemberId: parsed.data.paidByMemberId,
        title: parsed.data.title,
        description: parsed.data.description,
        amountPaise: totalPaise,
        date: parsed.data.date,
        splitType: parsed.data.splitType,
      },
      splitsOrPayerChanged ? splitsInput : null
    );

    if (!result) {
      res.status(404).json({ error: 'Shared bill not found.' });
      return;
    }

    res.json(result);
  } catch (err) {
    sendServerError(res, '[SpendMate] PUT /groups/:groupId/expenses/:expenseId failed:', err, 'Could not update shared bill.');
  }
});

const recordPaymentSchema = z.object({
  splitId: z.string().trim().min(1),
  amountRupees: z.number().finite().positive('Payment amount must be greater than zero.'),
  method: z.enum(['Cash', 'UPI', 'Card', 'Bank Transfer']),
  referenceId: z.string().trim().max(80).default(''),
  note: z.string().trim().max(200).default(''),
  mode: z.enum(['claim', 'verified']).default('claim'),
  confirmationAcknowledged: z.boolean().optional(),
  idempotencyKey: z.string().trim().min(8, 'Missing idempotency key.').max(120),
});

apiRouter.post(
  '/groups/:groupId/payments',
  wrapAsync('[SpendMate] POST /groups/:groupId/payments failed:', 'Could not record payment.', async (req, res) => {
    const ctx = await requireGroupMember(req, res, String(req.params.groupId));
    if (!ctx) return;

    const parsed = recordPaymentSchema.safeParse({
      ...req.body,
      amountRupees: Number(req.body?.amountRupees),
    });
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payment request.' });
      return;
    }

    // Prevent duplicate payment submissions using idempotencyKey
    const duplicate = await store.findPaymentByIdempotencyKey(parsed.data.idempotencyKey);
    if (duplicate) {
      res.status(409).json({ error: 'This payment was already submitted. Duplicate prevented.' });
      return;
    }

    const split = await store.findSplitById(ctx.group.id, parsed.data.splitId);
    if (!split) {
      res.status(404).json({ error: 'Expense share not found.' });
      return;
    }

    const groupExpense = await store.findGroupExpenseById(ctx.group.id, split.groupExpenseId);
    if (!groupExpense) {
      res.status(404).json({ error: 'Associated group expense not found.' });
      return;
    }

    if (split.memberId === groupExpense.paidByMemberId) {
      res.status(400).json({ error: 'The payer’s own share is already settled.' });
      return;
    }

    const amountPaise = rupeesToPaise(parsed.data.amountRupees);
    const remainingPaise = Math.max(0, split.sharePaise - split.verifiedPaidPaise);
    if (remainingPaise <= 0) {
      res.status(400).json({ error: 'This share is already fully paid and verified.' });
      return;
    }
    if (amountPaise > remainingPaise) {
      res.status(400).json({
        error: `Payment exceeds the remaining balance of ₹${paiseToRupees(remainingPaise).toFixed(2)}.`,
      });
      return;
    }

    // Only the payer (or group admin) may directly record a verified payment AND must confirm receipt.
    const canVerify =
      ctx.member.id === groupExpense.paidByMemberId || ctx.member.role === 'admin';
    const wantsVerified = parsed.data.mode === 'verified';

    if (wantsVerified && !canVerify) {
      res.status(403).json({
        error: 'Only the person who paid the bill or a group admin can mark a payment as verified. Submit it as pending verification instead.',
      });
      return;
    }
    if (wantsVerified && !parsed.data.confirmationAcknowledged) {
      res.status(400).json({
        error: 'Please confirm that the payment was actually received before verifying it.',
      });
      return;
    }
    if (!wantsVerified && parsed.data.method !== 'Cash' && !parsed.data.referenceId.trim()) {
      res.status(400).json({
        error: 'Enter the transaction reference / UTR number for non-cash payment claims.',
      });
      return;
    }

    const payment = await store.createPayment({
      groupId: ctx.group.id,
      groupExpenseId: groupExpense.id,
      splitId: split.id,
      fromMemberId: split.memberId,
      toMemberId: groupExpense.paidByMemberId,
      amountPaise,
      method: parsed.data.method,
      referenceId: parsed.data.referenceId.trim(),
      note: parsed.data.note.trim(),
      status: wantsVerified ? 'verified' : 'pending_verification',
      idempotencyKey: parsed.data.idempotencyKey,
      recordedByUserId: ctx.user.id,
      verifiedByUserId: wantsVerified ? ctx.user.id : null,
      verifiedAt: wantsVerified ? new Date().toISOString() : null,
    });

    res.status(201).json({ payment });
  })
);

const verifyPaymentSchema = z.object({
  action: z.enum(['verify', 'reject']),
  confirmationAcknowledged: z.boolean().optional(),
});

apiRouter.post(
  '/groups/:groupId/payments/:paymentId/review',
  wrapAsync('[SpendMate] POST /groups/:groupId/payments/:paymentId/review failed:', 'Could not review payment.', async (req, res) => {
    const ctx = await requireGroupMember(req, res, String(req.params.groupId));
    if (!ctx) return;

    const parsed = verifyPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid review action.' });
      return;
    }

    const payment = await store.findPaymentById(ctx.group.id, String(req.params.paymentId));
    if (!payment) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }
    if (payment.status !== 'pending_verification') {
      res.status(409).json({ error: 'This payment has already been reviewed.' });
      return;
    }

    const canVerify = ctx.member.id === payment.toMemberId || ctx.member.role === 'admin';
    if (!canVerify) {
      res.status(403).json({
        error: 'Only the recipient or a group admin can verify or reject this payment.',
      });
      return;
    }

    if (parsed.data.action === 'verify') {
      if (!parsed.data.confirmationAcknowledged) {
        res.status(400).json({ error: 'Confirm receipt before marking this payment verified.' });
        return;
      }
      const split = await store.findSplitById(ctx.group.id, payment.splitId);
      if (split) {
        const remaining = Math.max(0, split.sharePaise - split.verifiedPaidPaise);
        if (payment.amountPaise > remaining) {
          res.status(409).json({
            error: 'Verifying this payment would exceed the remaining owed balance.',
          });
          return;
        }
      }
    }

    const result = await store.updatePaymentStatus(
      ctx.group.id,
      payment.id,
      parsed.data.action === 'verify' ? 'verified' : 'rejected',
      ctx.user.id
    );
    res.json(result);
  })
);

// ---------- REPORTS & CSV EXPORT ----------
apiRouter.get(
  '/reports',
  wrapAsync('[SpendMate] GET /reports failed:', 'Could not load report.', async (req, res) => {
  const user = await store.findUserById(req.userId!);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }

  const todayStr = resolveTodayStr(typeof req.query.today === 'string' ? req.query.today : undefined);
  const reportType = typeof req.query.type === 'string' ? req.query.type : 'monthly';
  const startParam = typeof req.query.startDate === 'string' && isValidDateStr(req.query.startDate)
    ? req.query.startDate
    : reportType === 'daily'
    ? todayStr
    : reportType === 'weekly'
    ? addDaysStr(todayStr, -6)
    : reportType === 'yearly'
    ? `${todayStr.slice(0, 4)}-01-01`
    : `${monthFromDate(todayStr)}-01`;
  const endParam = typeof req.query.endDate === 'string' && isValidDateStr(req.query.endDate)
    ? req.query.endDate
    : todayStr;
  const format =
    req.query.format === 'xlsx'
      ? 'xlsx'
      : req.query.format === 'csv'
      ? 'csv'
      : 'json';

  const [categories, expenses, groups] = await Promise.all([
    store.listCategories(req.userId!),
    store.listExpenses(req.userId!),
    store.listGroupsForUser(user.id, user.email),
  ]);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const inRangeExpenses = expenses.filter(
    (e) => e.date >= startParam && e.date <= endParam && !isFutureDate(e.date, todayStr)
  );

  if (reportType === 'comparison') {
    const currentMonth =
      typeof req.query.currentMonth === 'string' && isValidMonthStr(req.query.currentMonth)
        ? req.query.currentMonth
        : monthFromDate(todayStr);
    const previousMonth =
      typeof req.query.previousMonth === 'string' && isValidMonthStr(req.query.previousMonth)
        ? req.query.previousMonth
        : shiftMonthStr(currentMonth, -1);

    const comparison = computeMonthlyComparison(
      categories,
      expenses,
      currentMonth,
      previousMonth,
      todayStr
    );

    if (format === 'xlsx') {
      const buffer = await buildExcelBuffer(
        'Monthly Comparison',
        [
          'Category',
          `${previousMonth} (INR)`,
          `${currentMonth} (INR)`,
          'Difference (INR)',
          'Change (%)',
          `${previousMonth} Txns`,
          `${currentMonth} Txns`,
          'Status',
        ],
        [
          ...comparison.categories.map((r) => [
            r.categoryName,
            paiseToRupees(r.previousPaise),
            paiseToRupees(r.currentPaise),
            paiseToRupees(r.diffPaise),
            r.changePercent !== null ? `${r.changePercent > 0 ? '+' : ''}${r.changePercent.toFixed(1)}%` : r.status === 'new' ? 'New' : '-',
            r.previousCount,
            r.currentCount,
            r.status,
          ]),
          [
            'TOTAL',
            paiseToRupees(comparison.previousTotalPaise),
            paiseToRupees(comparison.currentTotalPaise),
            paiseToRupees(comparison.diffPaise),
            comparison.changePercent !== null
              ? `${comparison.changePercent > 0 ? '+' : ''}${comparison.changePercent.toFixed(1)}%`
              : '-',
            comparison.previousTxCount,
            comparison.currentTxCount,
            comparison.diffPaise > 0 ? 'higher' : comparison.diffPaise < 0 ? 'lower' : 'same',
          ],
        ],
        [1, 2, 3]
      );
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="spendmate-comparison-${previousMonth}-vs-${currentMonth}.xlsx"`
      );
      res.send(buffer);
      return;
    }

    if (format === 'csv') {
      const csv = buildCsv(
        [
          'Category',
          `${previousMonth} (INR)`,
          `${currentMonth} (INR)`,
          'Difference (INR)',
          'Change (%)',
          'Status',
        ],
        comparison.categories.map((r) => [
          r.categoryName,
          paiseToRupees(r.previousPaise).toFixed(2),
          paiseToRupees(r.currentPaise).toFixed(2),
          paiseToRupees(r.diffPaise).toFixed(2),
          r.changePercent !== null ? `${r.changePercent.toFixed(1)}%` : r.status === 'new' ? 'New' : '-',
          r.status,
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="spendmate-comparison-${previousMonth}-vs-${currentMonth}.csv"`
      );
      res.send(csv);
      return;
    }

    res.json({
      type: 'comparison',
      startDate: `${previousMonth}-01`,
      endDate: `${currentMonth}-01`,
      totalPaise: comparison.currentTotalPaise,
      comparison,
      rows: comparison.categories,
    });
    return;
  }

  if (reportType === 'yearly') {
    const cappedEnd = endParam <= todayStr ? endParam : todayStr;
    const monthBuckets = new Map<
      string,
      { month: string; transactionCount: number; expensePaise: number; recoveredPaise: number }
    >();

    if (startParam <= cappedEnd) {
      let [y, m] = startParam.slice(0, 7).split('-').map(Number);
      const [endY, endM] = cappedEnd.slice(0, 7).split('-').map(Number);
      let count = 0;
      while ((y < endY || (y === endY && m <= endM)) && count < 60) {
        const key = `${y}-${String(m).padStart(2, '0')}`;
        monthBuckets.set(key, {
          month: key,
          transactionCount: 0,
          expensePaise: 0,
          recoveredPaise: 0,
        });
        m += 1;
        if (m > 12) {
          m = 1;
          y += 1;
        }
        count += 1;
      }
    }

    for (const exp of inRangeExpenses) {
      const key = monthFromDate(exp.date);
      const bucket = monthBuckets.get(key) || {
        month: key,
        transactionCount: 0,
        expensePaise: 0,
        recoveredPaise: 0,
      };
      bucket.transactionCount += 1;
      bucket.expensePaise += exp.amountPaise;
      monthBuckets.set(key, bucket);
    }

    const groupDataMap = await store.listGroupsDataMap(groups.map((g) => g.id));
    for (const data of groupDataMap.values()) {
      const myMember = data.members.find(
        (mem) =>
          mem.userId === user.id ||
          (mem.email && mem.email.toLowerCase() === user.email.toLowerCase())
      );
      if (!myMember) continue;
      for (const p of data.payments) {
        if (p.status !== 'verified' || p.toMemberId !== myMember.id) continue;
        const pDate = (p.verifiedAt || p.createdAt).slice(0, 10);
        if (!isValidDateStr(pDate) || pDate < startParam || pDate > endParam || isFutureDate(pDate, todayStr)) {
          continue;
        }
        const key = monthFromDate(pDate);
        const bucket = monthBuckets.get(key) || {
          month: key,
          transactionCount: 0,
          expensePaise: 0,
          recoveredPaise: 0,
        };
        bucket.recoveredPaise += p.amountPaise;
        monthBuckets.set(key, bucket);
      }
    }

    let runningExpenses = 0;
    let totalRecoveredPaise = 0;
    let totalTransactions = 0;
    const rows = Array.from(monthBuckets.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((b) => {
        runningExpenses += b.expensePaise;
        totalRecoveredPaise += b.recoveredPaise;
        totalTransactions += b.transactionCount;
        return {
          month: b.month,
          transactionCount: b.transactionCount,
          expensePaise: b.expensePaise,
          recoveredPaise: b.recoveredPaise,
          netOutflowPaise: b.expensePaise - b.recoveredPaise,
          cumulativeExpensePaise: runningExpenses,
        };
      });

    const summary = {
      totalExpensePaise: runningExpenses,
      totalRecoveredPaise,
      totalNetOutflowPaise: runningExpenses - totalRecoveredPaise,
      transactionCount: totalTransactions,
    };

    if (format === 'xlsx') {
      const buffer = await buildExcelBuffer(
        'Yearly Revenue',
        ['Month', 'Transactions', 'Expenses (INR)', 'Group Recovered (INR)', 'Net Outflow (INR)', 'Cumulative Expenses (INR)'],
        rows.map((r) => [
          r.month,
          r.transactionCount,
          paiseToRupees(r.expensePaise),
          paiseToRupees(r.recoveredPaise),
          paiseToRupees(r.netOutflowPaise),
          paiseToRupees(r.cumulativeExpensePaise),
        ]),
        [2, 3, 4, 5]
      );
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="spendmate-yearly-report-${startParam}-to-${endParam}.xlsx"`);
      res.send(buffer);
      return;
    }

    if (format === 'csv') {
      const csv = buildCsv(
        ['Month', 'Transactions', 'Expenses (INR)', 'Group Recovered (INR)', 'Net Outflow (INR)', 'Cumulative Expenses (INR)'],
        rows.map((r) => [
          r.month,
          r.transactionCount,
          paiseToRupees(r.expensePaise).toFixed(2),
          paiseToRupees(r.recoveredPaise).toFixed(2),
          paiseToRupees(r.netOutflowPaise).toFixed(2),
          paiseToRupees(r.cumulativeExpensePaise).toFixed(2),
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="spendmate-yearly-report-${startParam}-to-${endParam}.csv"`);
      res.send(csv);
      return;
    }

    res.json({
      type: 'yearly',
      startDate: startParam,
      endDate: endParam,
      totalPaise: runningExpenses,
      summary,
      rows,
    });
    return;
  }

  if (reportType === 'category') {
    const sums = new Map<string, { name: string; color: string; totalPaise: number; count: number }>();
    for (const exp of inRangeExpenses) {
      const cat = categoryMap.get(exp.categoryId);
      const curr = sums.get(exp.categoryId) || {
        name: cat?.name || 'Others',
        color: cat?.color || '#64748B',
        totalPaise: 0,
        count: 0,
      };
      curr.totalPaise += exp.amountPaise;
      curr.count += 1;
      sums.set(exp.categoryId, curr);
    }
    const rows = Array.from(sums.values()).sort((a, b) => b.totalPaise - a.totalPaise);
    const totalPaise = rows.reduce((s, r) => s + r.totalPaise, 0);

    if (format === 'xlsx') {
      const buffer = await buildExcelBuffer(
        'Category Report',
        ['Category', 'Transactions', 'Total (INR)', 'Share (%)'],
        rows.map((r) => [
          r.name,
          r.count,
          paiseToRupees(r.totalPaise),
          totalPaise > 0 ? Number(((r.totalPaise / totalPaise) * 100).toFixed(1)) : 0,
        ]),
        [2]
      );
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="spendmate-category-report-${startParam}-to-${endParam}.xlsx"`);
      res.send(buffer);
      return;
    }

    if (format === 'csv') {
      const csv = buildCsv(
        ['Category', 'Transactions', 'Total (INR)', 'Share (%)'],
        rows.map((r) => [
          r.name,
          r.count,
          paiseToRupees(r.totalPaise).toFixed(2),
          totalPaise > 0 ? ((r.totalPaise / totalPaise) * 100).toFixed(1) : '0.0',
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="spendmate-category-report-${startParam}-to-${endParam}.csv"`);
      res.send(csv);
      return;
    }

    res.json({ type: 'category', startDate: startParam, endDate: endParam, totalPaise, rows });
    return;
  }

  if (reportType === 'group' || reportType === 'outstanding') {
    const groupIdFilter =
      typeof req.query.groupId === 'string' && req.query.groupId.trim()
        ? req.query.groupId.trim()
        : null;
    const groupCategoryFilter =
      typeof req.query.groupCategory === 'string' && req.query.groupCategory.trim()
        ? req.query.groupCategory.trim().toLowerCase()
        : null;

    const availableGroups = groups.map((g) => ({
      id: g.id,
      name: g.name,
      category: g.category,
      color: g.color,
    }));

    const selectedGroups = groups.filter((g) => {
      if (groupIdFilter && g.id !== groupIdFilter) return false;
      if (groupCategoryFilter && g.category.toLowerCase() !== groupCategoryFilter) return false;
      return true;
    });

    const groupRows: Array<{
      groupId: string;
      groupName: string;
      groupCategory: string;
      groupColor: string;
      expenseTitle: string;
      date: string;
      memberName: string;
      paidByName: string;
      sharePaise: number;
      verifiedPaidPaise: number;
      remainingPaise: number;
      status: string;
    }> = [];

    const groupSummaries: Array<{
      groupId: string;
      groupName: string;
      category: string;
      color: string;
      rowCount: number;
      totalSharePaise: number;
      totalRemainingPaise: number;
      isSettled: boolean;
    }> = [];

    const groupDataMap = await store.listGroupsDataMap(selectedGroups.map((g) => g.id));
    for (const g of selectedGroups) {
      const data = groupDataMap.get(g.id) || { members: [], expenses: [], splits: [], payments: [] };
      const memberMap = new Map(data.members.map((m) => [m.id, m]));
      const expMap = new Map(data.expenses.map((e) => [e.id, e]));
      let gShare = 0;
      let gRemaining = 0;
      let gRows = 0;
      let gPending = 0;
      for (const s of data.splits) {
        const exp = expMap.get(s.groupExpenseId);
        if (!exp) continue;
        if (exp.date < startParam || exp.date > endParam) continue;
        const isPayer = s.memberId === exp.paidByMemberId;
        const remainingPaise = isPayer ? 0 : Math.max(0, s.sharePaise - s.verifiedPaidPaise);
        if (s.status === 'pending_verification') gPending += 1;
        gShare += s.sharePaise;
        gRemaining += remainingPaise;
        if (reportType === 'outstanding' && remainingPaise <= 0) continue;
        gRows += 1;
        groupRows.push({
          groupId: g.id,
          groupName: g.name,
          groupCategory: g.category,
          groupColor: g.color,
          expenseTitle: exp.title,
          date: exp.date,
          memberName: memberMap.get(s.memberId)?.name || 'Unknown',
          paidByName: memberMap.get(exp.paidByMemberId)?.name || 'Unknown',
          sharePaise: s.sharePaise,
          verifiedPaidPaise: isPayer ? s.sharePaise : s.verifiedPaidPaise,
          remainingPaise,
          status: s.status,
        });
      }
      groupSummaries.push({
        groupId: g.id,
        groupName: g.name,
        category: g.category,
        color: g.color,
        rowCount: gRows,
        totalSharePaise: gShare,
        totalRemainingPaise: gRemaining,
        isSettled: gShare > 0 && gRemaining === 0 && gPending === 0,
      });
    }

    const totalPaise = groupRows.reduce(
      (s, r) => s + (reportType === 'outstanding' ? r.remainingPaise : r.sharePaise),
      0
    );

    if (format === 'xlsx') {
      const buffer = await buildExcelBuffer(
        reportType === 'outstanding' ? 'Outstanding Report' : 'Group Report',
        ['Date', 'Category', 'Group', 'Expense', 'Member', 'Paid By', 'Share (INR)', 'Verified Paid (INR)', 'Remaining (INR)', 'Status'],
        groupRows.map((r) => [
          r.date,
          r.groupCategory,
          r.groupName,
          r.expenseTitle,
          r.memberName,
          r.paidByName,
          paiseToRupees(r.sharePaise),
          paiseToRupees(r.verifiedPaidPaise),
          paiseToRupees(r.remainingPaise),
          r.status.replace(/_/g, ' '),
        ]),
        [6, 7, 8]
      );
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="spendmate-${reportType}-report-${startParam}-to-${endParam}.xlsx"`);
      res.send(buffer);
      return;
    }

    if (format === 'csv') {
      const csv = buildCsv(
        ['Date', 'Category', 'Group', 'Expense', 'Member', 'Paid By', 'Share (INR)', 'Verified Paid (INR)', 'Remaining (INR)', 'Status'],
        groupRows.map((r) => [
          r.date,
          r.groupCategory,
          r.groupName,
          r.expenseTitle,
          r.memberName,
          r.paidByName,
          paiseToRupees(r.sharePaise).toFixed(2),
          paiseToRupees(r.verifiedPaidPaise).toFixed(2),
          paiseToRupees(r.remainingPaise).toFixed(2),
          r.status,
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="spendmate-${reportType}-report-${startParam}-to-${endParam}.csv"`);
      res.send(csv);
      return;
    }

    res.json({
      type: reportType,
      startDate: startParam,
      endDate: endParam,
      totalPaise,
      groups: availableGroups,
      groupSummaries,
      rows: groupRows,
    });
    return;
  }

  // Daily / Weekly / Monthly expense reports
  const sortedAsc = [...inRangeExpenses].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
  );
  let cumulative = 0;
  const rows = sortedAsc.map((e) => {
    cumulative += e.amountPaise;
    return {
      id: e.id,
      date: e.date,
      categoryName: categoryMap.get(e.categoryId)?.name || 'Others',
      description: e.description || '-',
      paymentMethod: e.paymentMethod,
      amountPaise: e.amountPaise,
      cumulativePaise: cumulative,
    };
  });

  if (format === 'xlsx') {
    const buffer = await buildExcelBuffer(
      `${reportType.charAt(0).toUpperCase()}${reportType.slice(1)} Report`,
      ['Date', 'Category', 'Description', 'Payment Method', 'Amount (INR)', 'Cumulative (INR)'],
      rows.map((r) => [
        r.date,
        r.categoryName,
        r.description,
        r.paymentMethod,
        paiseToRupees(r.amountPaise),
        paiseToRupees(r.cumulativePaise),
      ]),
      [4, 5]
    );
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="spendmate-${reportType}-report-${startParam}-to-${endParam}.xlsx"`);
    res.send(buffer);
    return;
  }

  if (format === 'csv') {
    const csv = buildCsv(
      ['Date', 'Category', 'Description', 'Payment Method', 'Amount (INR)', 'Cumulative (INR)'],
      rows.map((r) => [
        r.date,
        r.categoryName,
        r.description,
        r.paymentMethod,
        paiseToRupees(r.amountPaise).toFixed(2),
        paiseToRupees(r.cumulativePaise).toFixed(2),
      ])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="spendmate-${reportType}-report-${startParam}-to-${endParam}.csv"`);
    res.send(csv);
    return;
  }

  res.json({
    type: reportType,
    startDate: startParam,
    endDate: endParam,
    totalPaise: cumulative,
    rows,
  });
  })
);
