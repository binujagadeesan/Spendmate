import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { isMongoConnected } from '../config/db.ts';
import {
  BudgetModel,
  CategoryModel,
  ExpenseModel,
  GroupExpenseModel,
  GroupMemberModel,
  GroupModel,
  UserModel,
} from '../models/index.ts';
import { buildExcelBuffer } from '../utils/excel.ts';

export const adminRouter = Router();

const ADMIN_COOKIE_NAME = 'spendmate_admin';
const ADMIN_MAX_AGE_SECONDS = 24 * 60 * 60;

function isSecureRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return Boolean(process.env.VERCEL) || req.secure || proto === 'https';
}

function setAdminCookie(req: Request, res: Response, token: string): void {
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${ADMIN_MAX_AGE_SECONDS}`,
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearAdminCookie(req: Request, res: Response): void {
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const segment of raw.split(';')) {
    const idx = segment.indexOf('=');
    if (idx === -1) continue;
    if (segment.slice(0, idx).trim() === name) {
      return decodeURIComponent(segment.slice(idx + 1).trim());
    }
  }
  return null;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isAdminConfigured(): boolean {
  return Boolean((env.adminUsername && env.adminPassword) || env.adminKey);
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!isAdminConfigured()) {
    res.status(503).json({
      error: 'Admin access is not configured yet. Set ADMIN_USERNAME and ADMIN_PASSWORD in Vercel environment variables.',
    });
    return;
  }
  const token = readCookie(req, ADMIN_COOKIE_NAME) || '';
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as { role?: string };
    if (decoded?.role !== 'admin') {
      res.status(401).json({ error: 'Invalid admin session.' });
      return;
    }
    next();
  } catch {
    res.status(401).json({ error: 'Admin session expired. Please sign in again.' });
  }
}

adminRouter.post('/login', (req: Request, res: Response) => {
  if (!isAdminConfigured()) {
    res.status(503).json({
      error: 'Admin access is not configured yet. Add ADMIN_USERNAME and ADMIN_PASSWORD in Vercel environment variables and redeploy.',
    });
    return;
  }
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password ?? req.body?.key ?? '').trim();

  let valid = false;
  if (env.adminUsername && env.adminPassword) {
    const userOk = timingSafeEqualStr(username, env.adminUsername);
    const passOk = timingSafeEqualStr(password, env.adminPassword);
    valid = userOk && passOk;
  } else if (env.adminKey && password) {
    valid = timingSafeEqualStr(password, env.adminKey);
  }

  if (!valid) {
    res.status(401).json({ error: 'Invalid username or password.' });
    return;
  }
  const token = jwt.sign({ role: 'admin' }, env.jwtSecret, { expiresIn: '24h' });
  setAdminCookie(req, res, token);
  res.json({ ok: true });
});

adminRouter.post('/logout', (req: Request, res: Response) => {
  clearAdminCookie(req, res);
  res.json({ ok: true });
});

function buildLoginAnalytics(users: any[]) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const days: string[] = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86400000);
    days.push(d.toISOString().slice(0, 10));
  }
  const dayLoginMap = new Map<string, number>();
  const daySignupMap = new Map<string, number>();
  for (const d of days) {
    dayLoginMap.set(d, 0);
    daySignupMap.set(d, 0);
  }

  let active7d = 0;
  let active8to30d = 0;
  let inactive30d = 0;
  let neverLoggedIn = 0;
  const nowMs = Date.now();
  const todayKey = days[days.length - 1];
  let activeToday = 0;

  for (const u of users) {
    const createdKey =
      u.createdAt instanceof Date
        ? u.createdAt.toISOString().slice(0, 10)
        : String(u.createdAt || '').slice(0, 10);
    if (daySignupMap.has(createdKey)) {
      daySignupMap.set(createdKey, (daySignupMap.get(createdKey) || 0) + 1);
    }

    const dates: string[] = Array.isArray(u.loginDates) ? u.loginDates : [];
    for (const d of dates) {
      if (dayLoginMap.has(d)) {
        dayLoginMap.set(d, (dayLoginMap.get(d) || 0) + 1);
      }
    }
    if (dates.includes(todayKey)) activeToday += 1;

    if (!u.lastLoginAt) {
      neverLoggedIn += 1;
    } else {
      const diffDays = (nowMs - new Date(u.lastLoginAt).getTime()) / 86400000;
      if (diffDays <= 7) active7d += 1;
      else if (diffDays <= 30) active8to30d += 1;
      else inactive30d += 1;
    }
  }

  const dailySeries = days.map((date) => ({
    date,
    label: date.slice(5), // MM-DD
    logins: dayLoginMap.get(date) || 0,
    signups: daySignupMap.get(date) || 0,
  }));

  const prev7 = dailySeries.slice(0, 7);
  const last7 = dailySeries.slice(7, 14);
  const prev7Logins = prev7.reduce((s, r) => s + r.logins, 0);
  const last7Logins = last7.reduce((s, r) => s + r.logins, 0);
  const prev7Signups = prev7.reduce((s, r) => s + r.signups, 0);
  const last7Signups = last7.reduce((s, r) => s + r.signups, 0);

  return {
    activeToday,
    dailySeries,
    comparison: [
      { period: 'Previous 7 days', logins: prev7Logins, signups: prev7Signups },
      { period: 'Last 7 days', logins: last7Logins, signups: last7Signups },
    ],
    pieData: [
      { name: 'Active (7d)', value: active7d },
      { name: 'Active (8-30d)', value: active8to30d },
      { name: 'Inactive (30d+)', value: inactive30d },
      { name: 'Never logged in', value: neverLoggedIn },
    ].filter((d) => d.value > 0),
  };
}

adminRouter.get('/overview', requireAdmin, async (_req: Request, res: Response) => {
  if (!isMongoConnected()) {
    res.status(503).json({ error: 'Database is not connected.' });
    return;
  }
  try {
    const [users, expenseCount, groupCount, expAgg, userExpCounts] = await Promise.all([
      UserModel.find({}, { name: 1, email: 1, mobile: 1, createdAt: 1, theme: 1, lastLoginAt: 1, loginDates: 1 })
        .sort({ createdAt: -1 })
        .lean(),
      ExpenseModel.countDocuments({}),
      GroupModel.countDocuments({}),
      ExpenseModel.aggregate([{ $group: { _id: null, totalPaise: { $sum: '$amountPaise' } } }]),
      ExpenseModel.aggregate([{ $group: { _id: '$userId', count: { $sum: 1 }, totalPaise: { $sum: '$amountPaise' } } }]),
    ]);

    const analytics = buildLoginAnalytics(users as any[]);

    const expByUser = new Map<string, { count: number; totalPaise: number }>();
    for (const row of userExpCounts) {
      expByUser.set(String(row._id), {
        count: Number(row.count || 0),
        totalPaise: Number(row.totalPaise || 0),
      });
    }

    res.json({
      stats: {
        userCount: users.length,
        expenseCount,
        groupCount,
        totalSpendPaise: Number(expAgg[0]?.totalPaise || 0),
        activeToday: analytics.activeToday,
      },
      analytics,
      users: users.map((u: any) => {
        const id = String(u._id);
        const info = expByUser.get(id) || { count: 0, totalPaise: 0 };
        return {
          id,
          name: u.name,
          email: u.email,
          mobile: u.mobile || '',
          createdAt: u.createdAt instanceof Date ? u.createdAt.toISOString() : String(u.createdAt || ''),
          expenseCount: info.count,
          totalSpendPaise: info.totalPaise,
        };
      }),
    });
  } catch (err) {
    console.error('[admin/overview]', (err as Error)?.message || err);
    res.status(500).json({ error: 'Could not load admin overview.' });
  }
});

adminRouter.get('/export-logins', requireAdmin, async (_req: Request, res: Response) => {
  if (!isMongoConnected()) {
    res.status(503).json({ error: 'Database is not connected.' });
    return;
  }
  try {
    const users = await UserModel.find({}, { name: 1, email: 1, mobile: 1, createdAt: 1, lastLoginAt: 1, loginDates: 1 })
      .sort({ createdAt: -1 })
      .lean();
    const analytics = buildLoginAnalytics(users as any[]);
    const rows = analytics.dailySeries.map((r) => [r.date, r.logins, r.signups]);
    const buffer = await buildExcelBuffer(
      'Daily Login Trend',
      ['Date', 'Daily Logins', 'New Signups'],
      rows
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="spendmate-login-analytics.xlsx"');
    res.send(buffer);
  } catch (err) {
    console.error('[admin/export-logins]', (err as Error)?.message || err);
    res.status(500).json({ error: 'Could not export login analytics.' });
  }
});

adminRouter.get('/users/:userId/details', requireAdmin, async (req: Request, res: Response) => {
  if (!isMongoConnected()) {
    res.status(503).json({ error: 'Database is not connected.' });
    return;
  }
  const { userId } = req.params;
  try {
    const user: any = await UserModel.findById(userId, { name: 1, email: 1, mobile: 1, createdAt: 1 }).lean();
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const [categories, expenses, groups] = await Promise.all([
      CategoryModel.find({ userId }, { name: 1, color: 1 }).lean(),
      ExpenseModel.find({ userId }).sort({ date: -1, createdAt: -1 }).lean(),
      GroupModel.find({ createdBy: userId }).sort({ createdAt: -1 }).lean(),
    ]);

    const catMap = new Map<string, { name: string; color: string }>();
    for (const c of categories as any[]) {
      catMap.set(String(c._id), { name: String(c.name || 'Others'), color: String(c.color || '#64748B') });
    }

    const groupIds = (groups as any[]).map((g) => g._id);
    const [memberCounts, groupExpAgg] = groupIds.length
      ? await Promise.all([
          GroupMemberModel.aggregate([
            { $match: { groupId: { $in: groupIds } } },
            { $group: { _id: '$groupId', count: { $sum: 1 } } },
          ]),
          GroupExpenseModel.aggregate([
            { $match: { groupId: { $in: groupIds } } },
            { $group: { _id: '$groupId', count: { $sum: 1 }, totalPaise: { $sum: '$amountPaise' } } },
          ]),
        ])
      : [[], []];

    const memberCountMap = new Map<string, number>();
    for (const row of memberCounts) memberCountMap.set(String(row._id), Number(row.count || 0));
    const groupExpMap = new Map<string, { count: number; totalPaise: number }>();
    for (const row of groupExpAgg) {
      groupExpMap.set(String(row._id), {
        count: Number(row.count || 0),
        totalPaise: Number(row.totalPaise || 0),
      });
    }

    res.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        mobile: user.mobile || '',
        createdAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : String(user.createdAt || ''),
      },
      expenses: (expenses as any[]).map((e) => {
        const cat = catMap.get(String(e.categoryId)) || { name: 'Others', color: '#64748B' };
        return {
          id: String(e._id),
          date: e.date,
          description: e.description || '',
          categoryName: cat.name,
          categoryColor: cat.color,
          paymentMethod: e.paymentMethod || '',
          amountPaise: Number(e.amountPaise || 0),
        };
      }),
      groups: (groups as any[]).map((g) => {
        const gid = String(g._id);
        const expInfo = groupExpMap.get(gid) || { count: 0, totalPaise: 0 };
        return {
          id: gid,
          name: g.name,
          category: g.category || 'General',
          color: g.color || '#059669',
          inviteCode: g.inviteCode || '',
          memberCount: memberCountMap.get(gid) || 0,
          expenseCount: expInfo.count,
          totalSpendPaise: expInfo.totalPaise,
          createdAt: g.createdAt instanceof Date ? g.createdAt.toISOString() : String(g.createdAt || ''),
        };
      }),
    });
  } catch (err) {
    console.error('[admin/user-details]', (err as Error)?.message || err);
    res.status(500).json({ error: 'Could not load user details.' });
  }
});

adminRouter.delete('/users/:userId', requireAdmin, async (req: Request, res: Response) => {
  if (!isMongoConnected()) {
    res.status(503).json({ error: 'Database is not connected.' });
    return;
  }
  const { userId } = req.params;
  try {
    const deleted = await UserModel.findByIdAndDelete(userId);
    if (!deleted) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    await Promise.all([
      ExpenseModel.deleteMany({ userId }),
      BudgetModel.deleteMany({ userId }),
      CategoryModel.deleteMany({ userId }),
    ]);
    res.json({ ok: true });
  } catch (err) {
    console.error('[admin/delete-user]', (err as Error)?.message || err);
    res.status(500).json({ error: 'Could not delete user.' });
  }
});
