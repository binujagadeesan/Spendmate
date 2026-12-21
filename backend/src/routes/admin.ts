import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { isMongoConnected } from '../config/db.ts';
import {
  BudgetModel,
  CategoryModel,
  ExpenseModel,
  GroupModel,
  UserModel,
} from '../models/index.ts';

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

adminRouter.get('/overview', requireAdmin, async (_req: Request, res: Response) => {
  if (!isMongoConnected()) {
    res.status(503).json({ error: 'Database is not connected.' });
    return;
  }
  try {
    const [users, expenseCount, groupCount, expAgg, userExpCounts, categoryAgg] = await Promise.all([
      UserModel.find({}, { name: 1, email: 1, mobile: 1, createdAt: 1, theme: 1 })
        .sort({ createdAt: -1 })
        .lean(),
      ExpenseModel.countDocuments({}),
      GroupModel.countDocuments({}),
      ExpenseModel.aggregate([{ $group: { _id: null, totalPaise: { $sum: '$amountPaise' } } }]),
      ExpenseModel.aggregate([{ $group: { _id: '$userId', count: { $sum: 1 }, totalPaise: { $sum: '$amountPaise' } } }]),
      CategoryModel.aggregate([
        {
          $group: {
            _id: { $toLower: '$name' },
            name: { $first: '$name' },
            color: { $first: '$color' },
            icon: { $first: '$icon' },
            count: { $sum: 1 },
          },
        },
        { $sort: { name: 1 } },
      ]),
    ]);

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
      },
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
      categories: categoryAgg.map((c: any) => ({
        name: String(c.name || ''),
        color: String(c.color || '#059669'),
        icon: typeof c.icon === 'string' ? c.icon : '',
        count: Number(c.count || 0),
      })),
    });
  } catch (err) {
    console.error('[admin/overview]', (err as Error)?.message || err);
    res.status(500).json({ error: 'Could not load admin overview.' });
  }
});

adminRouter.patch('/categories/emoji', requireAdmin, async (req: Request, res: Response) => {
  if (!isMongoConnected()) {
    res.status(503).json({ error: 'Database is not connected.' });
    return;
  }
  const name = String(req.body?.name || '').trim();
  const icon = String(req.body?.icon || '').trim().slice(0, 16);
  if (!name) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  try {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const result = await CategoryModel.updateMany(
      { name: { $regex: `^${escaped}$`, $options: 'i' } },
      { $set: { icon } }
    );
    res.json({ ok: true, matched: result.matchedCount, modified: result.modifiedCount });
  } catch (err) {
    console.error('[admin/category-emoji]', (err as Error)?.message || err);
    res.status(500).json({ error: 'Could not update category emoji.' });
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
