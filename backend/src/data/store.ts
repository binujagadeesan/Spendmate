import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { hasMongoUri, isMongoConnected } from '../config/db.ts';

/**
 * When MONGODB_URI is configured, never silently fall back to the local/tmp
 * JSON store on transient disconnects — throw so the API returns 503 and retries.
 */
function useMongo(): boolean {
  if (hasMongoUri()) {
    if (!isMongoConnected()) {
      throw new Error('DATABASE_UNAVAILABLE');
    }
    return true;
  }
  return isMongoConnected();
}
import {
  BudgetModel,
  CategoryModel,
  ExpenseModel,
  ExpenseSplitModel,
  GroupExpenseModel,
  GroupMemberModel,
  GroupModel,
  PaymentModel,
  UserModel,
} from '../models/index.ts';
import {
  BudgetRecord,
  CategoryRecord,
  DEFAULT_CATEGORIES,
  ExpenseRecord,
  ExpenseSplitRecord,
  GroupExpenseRecord,
  GroupMemberRecord,
  GroupPaymentMethod,
  GroupRecord,
  PaymentMethod,
  PaymentRecord,
  PaymentWorkflowStatus,
  pickDefaultGroupColor,
  SplitStatus,
  SplitType,
  UserRecord,
} from '../types.ts';
import { mobileLookupCandidates, normalizeMobile } from '../utils/phone.ts';

interface LocalDatabase {
  users: UserRecord[];
  categories: CategoryRecord[];
  expenses: ExpenseRecord[];
  budgets: BudgetRecord[];
  groups: GroupRecord[];
  groupMembers: GroupMemberRecord[];
  groupExpenses: GroupExpenseRecord[];
  expenseSplits: ExpenseSplitRecord[];
  payments: PaymentRecord[];
}

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'spendmate-data')
  : path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'spendmate.json');

const EMPTY_DB: LocalDatabase = {
  users: [],
  categories: [],
  expenses: [],
  budgets: [],
  groups: [],
  groupMembers: [],
  groupExpenses: [],
  expenseSplits: [],
  payments: [],
};

let cachedDb: LocalDatabase | null = null;

function generateId(): string {
  return new mongoose.Types.ObjectId().toHexString();
}

function generateInviteCode(): string {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function loadLocalDb(): LocalDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
      cachedDb = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        categories: Array.isArray(parsed.categories) ? parsed.categories : [],
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
        budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
        groups: Array.isArray(parsed.groups) ? parsed.groups : [],
        groupMembers: Array.isArray(parsed.groupMembers) ? parsed.groupMembers : [],
        groupExpenses: Array.isArray(parsed.groupExpenses) ? parsed.groupExpenses : [],
        expenseSplits: Array.isArray(parsed.expenseSplits) ? parsed.expenseSplits : [],
        payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      };
      return cachedDb;
    }
  } catch (err) {
    console.error('[SpendMate] Failed to read local store, initializing empty store:', (err as Error).message);
  }
  cachedDb = structuredClone(EMPTY_DB);
  return cachedDb;
}

function persistLocalDb(db: LocalDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
  cachedDb = db;
}

function isValidObjectId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id);
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function mapUser(doc: any): UserRecord {
  return {
    id: String(doc._id || doc.id),
    name: doc.name,
    email: doc.email,
    mobile: typeof doc.mobile === 'string' ? doc.mobile : '',
    passwordHash: doc.passwordHash,
    currency: doc.currency || 'INR',
    theme: doc.theme === 'dark' ? 'dark' : 'light',
    hiddenDefaultCategories: Array.isArray(doc.hiddenDefaultCategories)
      ? doc.hiddenDefaultCategories.map((s: unknown) => String(s).trim().toLowerCase())
      : [],
    resetTokenHash: doc.resetTokenHash || null,
    resetTokenExpiresAt: doc.resetTokenExpiresAt ? toIso(doc.resetTokenExpiresAt) : null,
    createdAt: toIso(doc.createdAt),
  };
}

function mapCategory(doc: any): CategoryRecord {
  return {
    id: String(doc._id || doc.id),
    userId: String(doc.userId),
    name: doc.name,
    color: doc.color || '#059669',
    icon: typeof doc.icon === 'string' ? doc.icon : '',
    isDefault: Boolean(doc.isDefault),
    createdAt: toIso(doc.createdAt),
  };
}

function mapExpense(doc: any): ExpenseRecord {
  return {
    id: String(doc._id || doc.id),
    userId: String(doc.userId),
    categoryId: String(doc.categoryId),
    amountPaise: Number(doc.amountPaise),
    date: doc.date,
    description: doc.description || '',
    paymentMethod: doc.paymentMethod as PaymentMethod,
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

function mapBudget(doc: any): BudgetRecord {
  return {
    id: String(doc._id || doc.id),
    userId: String(doc.userId),
    categoryId: String(doc.categoryId),
    dailyLimitPaise: doc.dailyLimitPaise === null || doc.dailyLimitPaise === undefined ? null : Number(doc.dailyLimitPaise),
    monthlyLimitPaise: doc.monthlyLimitPaise === null || doc.monthlyLimitPaise === undefined ? null : Number(doc.monthlyLimitPaise),
    updatedAt: toIso(doc.updatedAt),
  };
}

function mapGroup(doc: any): GroupRecord {
  const id = String(doc._id || doc.id);
  const name = doc.name || '';
  return {
    id,
    name,
    description: doc.description || '',
    category: doc.category && String(doc.category).trim() ? String(doc.category).trim() : 'General',
    color:
      doc.color && /^#[0-9A-Fa-f]{6}$/.test(String(doc.color))
        ? String(doc.color)
        : pickDefaultGroupColor(id || name),
    createdBy: String(doc.createdBy),
    inviteCode: doc.inviteCode,
    createdAt: toIso(doc.createdAt),
  };
}

function mapGroupMember(doc: any): GroupMemberRecord {
  return {
    id: String(doc._id || doc.id),
    groupId: String(doc.groupId),
    userId: doc.userId ? String(doc.userId) : null,
    name: doc.name,
    email: doc.email || '',
    role: doc.role === 'admin' ? 'admin' : 'member',
    joinedAt: toIso(doc.joinedAt || doc.createdAt),
  };
}

function mapGroupExpense(doc: any): GroupExpenseRecord {
  return {
    id: String(doc._id || doc.id),
    groupId: String(doc.groupId),
    paidByMemberId: String(doc.paidByMemberId),
    createdByUserId: String(doc.createdByUserId),
    title: doc.title,
    description: doc.description || '',
    amountPaise: Number(doc.amountPaise),
    date: doc.date,
    splitType: doc.splitType as SplitType,
    createdAt: toIso(doc.createdAt),
  };
}

function mapSplit(doc: any): ExpenseSplitRecord {
  return {
    id: String(doc._id || doc.id),
    groupId: String(doc.groupId),
    groupExpenseId: String(doc.groupExpenseId),
    memberId: String(doc.memberId),
    sharePaise: Number(doc.sharePaise),
    verifiedPaidPaise: Number(doc.verifiedPaidPaise || 0),
    pendingClaimPaise: Number(doc.pendingClaimPaise || 0),
    status: doc.status as SplitStatus,
  };
}

function mapPayment(doc: any): PaymentRecord {
  return {
    id: String(doc._id || doc.id),
    groupId: String(doc.groupId),
    groupExpenseId: String(doc.groupExpenseId),
    splitId: String(doc.splitId),
    fromMemberId: String(doc.fromMemberId),
    toMemberId: String(doc.toMemberId),
    amountPaise: Number(doc.amountPaise),
    method: doc.method as GroupPaymentMethod,
    referenceId: doc.referenceId || '',
    note: doc.note || '',
    status: doc.status as PaymentWorkflowStatus,
    idempotencyKey: doc.idempotencyKey,
    recordedByUserId: String(doc.recordedByUserId),
    verifiedByUserId: doc.verifiedByUserId ? String(doc.verifiedByUserId) : null,
    verifiedAt: doc.verifiedAt ? toIso(doc.verifiedAt) : null,
    createdAt: toIso(doc.createdAt),
  };
}

export function deriveSplitStatus(
  sharePaise: number,
  verifiedPaidPaise: number,
  pendingClaimPaise: number,
  isPayerOwnShare: boolean
): SplitStatus {
  if (isPayerOwnShare || verifiedPaidPaise >= sharePaise) return 'paid';
  if (verifiedPaidPaise > 0) return 'partial';
  if (pendingClaimPaise > 0) return 'pending_verification';
  return 'unpaid';
}

export const store = {
  // ---------- USERS ----------
  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.trim().toLowerCase();
    if (useMongo()) {
      const doc = await UserModel.findOne({ email: normalized }).lean();
      return doc ? mapUser(doc) : null;
    }
    const db = loadLocalDb();
    return db.users.find((u) => u.email === normalized) || null;
  },

  async findUserByMobile(mobile: string): Promise<UserRecord | null> {
    const candidates = mobileLookupCandidates(mobile);
    if (candidates.length === 0) return null;
    if (useMongo()) {
      const doc = await UserModel.findOne({ mobile: { $in: candidates } }).lean();
      return doc ? mapUser(doc) : null;
    }
    const db = loadLocalDb();
    const candidateSet = new Set(candidates);
    return (
      db.users.find((u) => u.mobile && candidateSet.has(normalizeMobile(u.mobile))) || null
    );
  },

  async findUserById(id: string): Promise<UserRecord | null> {
    if (useMongo()) {
      if (!isValidObjectId(id)) return null;
      const doc = await UserModel.findById(id).lean();
      return doc ? mapUser(doc) : null;
    }
    const db = loadLocalDb();
    return db.users.find((u) => u.id === id) || null;
  },

  async createUser(input: {
    name: string;
    email: string;
    mobile?: string;
    passwordHash: string;
  }): Promise<UserRecord> {
    const normalized = input.email.trim().toLowerCase();
    const normalizedMobile = input.mobile ? normalizeMobile(input.mobile) : '';
    if (useMongo()) {
      const doc = await UserModel.create({
        name: input.name.trim(),
        email: normalized,
        mobile: normalizedMobile,
        passwordHash: input.passwordHash,
      });
      await CategoryModel.insertMany(
        DEFAULT_CATEGORIES.map((c) => ({
          userId: doc._id,
          name: c.name,
          color: c.color,
          isDefault: true,
        }))
      );
      return mapUser(doc);
    }

    const db = loadLocalDb();
    const now = new Date().toISOString();
    const user: UserRecord = {
      id: generateId(),
      name: input.name.trim(),
      email: normalized,
      mobile: normalizedMobile,
      passwordHash: input.passwordHash,
      currency: 'INR',
      theme: 'light',
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      createdAt: now,
    };
    db.users.push(user);
    for (const c of DEFAULT_CATEGORIES) {
      db.categories.push({
        id: generateId(),
        userId: user.id,
        name: c.name,
        color: c.color,
        isDefault: true,
        createdAt: now,
      });
    }
    persistLocalDb(db);
    return user;
  },

  async updateUser(
    id: string,
    patch: Partial<Pick<UserRecord, 'name' | 'mobile' | 'theme' | 'passwordHash' | 'resetTokenHash' | 'resetTokenExpiresAt'>>
  ): Promise<UserRecord | null> {
    if (useMongo()) {
      if (!isValidObjectId(id)) return null;
      const doc = await UserModel.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after' }).lean();
      return doc ? mapUser(doc) : null;
    }
    const db = loadLocalDb();
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    db.users[idx] = { ...db.users[idx], ...patch };
    persistLocalDb(db);
    return db.users[idx];
  },

  async findUserByResetTokenHash(tokenHash: string): Promise<UserRecord | null> {
    if (useMongo()) {
      const doc = await UserModel.findOne({ resetTokenHash: tokenHash }).lean();
      return doc ? mapUser(doc) : null;
    }
    const db = loadLocalDb();
    return db.users.find((u) => u.resetTokenHash === tokenHash) || null;
  },

  // ---------- CATEGORIES ----------
  async listCategories(userId: string): Promise<CategoryRecord[]> {
    const sortByName = (list: CategoryRecord[]) =>
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

    if (useMongo()) {
      const existingDocs = await CategoryModel.find({ userId }).lean();
      const existingNames = new Set(existingDocs.map((d: any) => String(d.name).trim().toLowerCase()));
      const candidates = DEFAULT_CATEGORIES.filter(
        (c) => !existingNames.has(c.name.trim().toLowerCase())
      );
      if (candidates.length > 0) {
        const userDoc = isValidObjectId(userId)
          ? await UserModel.findById(userId, { hiddenDefaultCategories: 1 }).lean()
          : null;
        const hidden = new Set(
          Array.isArray((userDoc as any)?.hiddenDefaultCategories)
            ? (userDoc as any).hiddenDefaultCategories.map((n: unknown) =>
                String(n).trim().toLowerCase()
              )
            : []
        );
        const missing = candidates.filter((c) => !hidden.has(c.name.trim().toLowerCase()));
        if (missing.length > 0) {
          try {
            await CategoryModel.insertMany(
              missing.map((c) => ({
                userId,
                name: c.name,
                color: c.color,
                isDefault: true,
              })),
              { ordered: false }
            );
          } catch (err: any) {
            const allDuplicate =
              err?.code === 11000 ||
              (Array.isArray(err?.writeErrors) &&
                err.writeErrors.length > 0 &&
                err.writeErrors.every((we: any) => we?.code === 11000));
            if (!allDuplicate) throw err;
          }
          const updatedDocs = await CategoryModel.find({ userId }).lean();
          return sortByName(updatedDocs.map(mapCategory));
        }
      }
      return sortByName(existingDocs.map(mapCategory));
    }
    const db = loadLocalDb();
    const localUser = db.users.find((u) => u.id === userId);
    const hidden = new Set(
      (localUser?.hiddenDefaultCategories || []).map((n) => n.trim().toLowerCase())
    );
    const userCategories = db.categories.filter((c) => c.userId === userId);
    const existingNames = new Set(userCategories.map((c) => c.name.trim().toLowerCase()));
    const missing = DEFAULT_CATEGORIES.filter((c) => {
      const key = c.name.trim().toLowerCase();
      return !existingNames.has(key) && !hidden.has(key);
    });
    if (missing.length > 0) {
      const now = new Date().toISOString();
      for (const c of missing) {
        db.categories.push({
          id: generateId(),
          userId,
          name: c.name,
          color: c.color,
          isDefault: true,
          createdAt: now,
        });
      }
      persistLocalDb(db);
    }
    return sortByName(db.categories.filter((c) => c.userId === userId));
  },

  async findCategoryById(userId: string, categoryId: string): Promise<CategoryRecord | null> {
    if (useMongo()) {
      if (!isValidObjectId(categoryId)) return null;
      const doc = await CategoryModel.findOne({ _id: categoryId, userId }).lean();
      return doc ? mapCategory(doc) : null;
    }
    const db = loadLocalDb();
    return db.categories.find((c) => c.id === categoryId && c.userId === userId) || null;
  },

  async createCategory(
    userId: string,
    name: string,
    color: string,
    icon = ''
  ): Promise<CategoryRecord> {
    const trimmed = name.trim();
    const cleanIcon = icon.trim();
    const key = trimmed.toLowerCase();
    if (useMongo()) {
      const doc = await CategoryModel.create({
        userId,
        name: trimmed,
        color,
        icon: cleanIcon,
        isDefault: false,
      });
      if (isValidObjectId(userId)) {
        await UserModel.updateOne(
          { _id: userId },
          { $pull: { hiddenDefaultCategories: key } }
        );
      }
      return mapCategory(doc);
    }
    const db = loadLocalDb();
    const exists = db.categories.some(
      (c) => c.userId === userId && c.name.toLowerCase() === key
    );
    if (exists) {
      throw new Error('DUPLICATE_CATEGORY');
    }
    const localUser = db.users.find((u) => u.id === userId);
    if (localUser?.hiddenDefaultCategories?.includes(key)) {
      localUser.hiddenDefaultCategories = localUser.hiddenDefaultCategories.filter((n) => n !== key);
    }
    const cat: CategoryRecord = {
      id: generateId(),
      userId,
      name: trimmed,
      color,
      icon: cleanIcon,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };
    db.categories.push(cat);
    persistLocalDb(db);
    return cat;
  },

  async updateCategory(
    userId: string,
    categoryId: string,
    patch: Partial<{ name: string; color: string; icon: string }>
  ): Promise<CategoryRecord | null> {
    const cleanPatch: Record<string, string> = {};
    if (patch.name !== undefined) cleanPatch.name = patch.name.trim();
    if (patch.color !== undefined) cleanPatch.color = patch.color;
    if (patch.icon !== undefined) cleanPatch.icon = patch.icon.trim();

    if (useMongo()) {
      if (!isValidObjectId(categoryId)) return null;
      const existing = await CategoryModel.findOne({ _id: categoryId, userId }).lean();
      if (!existing) return null;
      if (cleanPatch.name) {
        const collision = await CategoryModel.findOne({
          userId,
          _id: { $ne: categoryId },
          name: { $regex: `^${cleanPatch.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
        }).lean();
        if (collision) {
          throw new Error('DUPLICATE_CATEGORY');
        }
      }
      const updated = await CategoryModel.findOneAndUpdate(
        { _id: categoryId, userId },
        { $set: cleanPatch },
        { returnDocument: 'after' }
      ).lean();
      return updated ? mapCategory(updated) : null;
    }

    const db = loadLocalDb();
    const idx = db.categories.findIndex((c) => c.id === categoryId && c.userId === userId);
    if (idx === -1) return null;
    if (cleanPatch.name) {
      const targetKey = cleanPatch.name.toLowerCase();
      const collision = db.categories.some(
        (c) => c.userId === userId && c.id !== categoryId && c.name.toLowerCase() === targetKey
      );
      if (collision) {
        throw new Error('DUPLICATE_CATEGORY');
      }
    }
    db.categories[idx] = { ...db.categories[idx], ...cleanPatch };
    persistLocalDb(db);
    return db.categories[idx];
  },

  async deleteCategory(userId: string, categoryId: string): Promise<'deleted' | 'not_found' | 'default' | 'in_use'> {
    if (useMongo()) {
      if (!isValidObjectId(categoryId)) return 'not_found';
      const cat = await CategoryModel.findOne({ _id: categoryId, userId }).lean();
      if (!cat) return 'not_found';
      const inUse = await ExpenseModel.exists({ userId, categoryId });
      if (inUse) return 'in_use';
      await BudgetModel.deleteMany({ userId, categoryId });
      await CategoryModel.deleteOne({ _id: categoryId, userId });
      if ((cat as any).isDefault && isValidObjectId(userId)) {
        await UserModel.updateOne(
          { _id: userId },
          { $addToSet: { hiddenDefaultCategories: String((cat as any).name).trim().toLowerCase() } }
        );
      }
      return 'deleted';
    }
    const db = loadLocalDb();
    const cat = db.categories.find((c) => c.id === categoryId && c.userId === userId);
    if (!cat) return 'not_found';
    if (db.expenses.some((e) => e.userId === userId && e.categoryId === categoryId)) return 'in_use';
    db.budgets = db.budgets.filter((b) => !(b.userId === userId && b.categoryId === categoryId));
    db.categories = db.categories.filter((c) => !(c.id === categoryId && c.userId === userId));
    if (cat.isDefault) {
      const localUser = db.users.find((u) => u.id === userId);
      if (localUser) {
        const key = cat.name.trim().toLowerCase();
        const set = new Set(localUser.hiddenDefaultCategories || []);
        set.add(key);
        localUser.hiddenDefaultCategories = Array.from(set);
      }
    }
    persistLocalDb(db);
    return 'deleted';
  },

  // ---------- EXPENSES ----------
  async listExpenses(userId: string): Promise<ExpenseRecord[]> {
    if (useMongo()) {
      const docs = await ExpenseModel.find({ userId }).sort({ date: -1, createdAt: -1 }).lean();
      return docs.map(mapExpense);
    }
    const db = loadLocalDb();
    return db.expenses
      .filter((e) => e.userId === userId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  },

  async createExpense(
    userId: string,
    input: {
      categoryId: string;
      amountPaise: number;
      date: string;
      description: string;
      paymentMethod: PaymentMethod;
    }
  ): Promise<ExpenseRecord> {
    if (useMongo()) {
      const doc = await ExpenseModel.create({ userId, ...input });
      return mapExpense(doc);
    }
    const db = loadLocalDb();
    const now = new Date().toISOString();
    const expense: ExpenseRecord = {
      id: generateId(),
      userId,
      categoryId: input.categoryId,
      amountPaise: input.amountPaise,
      date: input.date,
      description: input.description,
      paymentMethod: input.paymentMethod,
      createdAt: now,
      updatedAt: now,
    };
    db.expenses.push(expense);
    persistLocalDb(db);
    return expense;
  },

  async updateExpense(
    userId: string,
    expenseId: string,
    patch: Partial<{
      categoryId: string;
      amountPaise: number;
      date: string;
      description: string;
      paymentMethod: PaymentMethod;
    }>
  ): Promise<ExpenseRecord | null> {
    if (useMongo()) {
      if (!isValidObjectId(expenseId)) return null;
      const doc = await ExpenseModel.findOneAndUpdate(
        { _id: expenseId, userId },
        { $set: patch },
        { returnDocument: 'after' }
      ).lean();
      return doc ? mapExpense(doc) : null;
    }
    const db = loadLocalDb();
    const idx = db.expenses.findIndex((e) => e.id === expenseId && e.userId === userId);
    if (idx === -1) return null;
    db.expenses[idx] = {
      ...db.expenses[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    persistLocalDb(db);
    return db.expenses[idx];
  },

  async deleteExpense(userId: string, expenseId: string): Promise<boolean> {
    if (useMongo()) {
      if (!isValidObjectId(expenseId)) return false;
      const res = await ExpenseModel.deleteOne({ _id: expenseId, userId });
      return res.deletedCount > 0;
    }
    const db = loadLocalDb();
    const before = db.expenses.length;
    db.expenses = db.expenses.filter((e) => !(e.id === expenseId && e.userId === userId));
    if (db.expenses.length === before) return false;
    persistLocalDb(db);
    return true;
  },

  // ---------- BUDGETS ----------
  async listBudgets(userId: string): Promise<BudgetRecord[]> {
    if (useMongo()) {
      const docs = await BudgetModel.find({ userId }).lean();
      return docs.map(mapBudget);
    }
    const db = loadLocalDb();
    return db.budgets.filter((b) => b.userId === userId);
  },

  async upsertBudget(
    userId: string,
    categoryId: string,
    dailyLimitPaise: number | null,
    monthlyLimitPaise: number | null
  ): Promise<BudgetRecord> {
    if (useMongo()) {
      const doc = await BudgetModel.findOneAndUpdate(
        { userId, categoryId },
        { $set: { dailyLimitPaise, monthlyLimitPaise } },
        { upsert: true, returnDocument: 'after' }
      ).lean();
      return mapBudget(doc);
    }
    const db = loadLocalDb();
    const now = new Date().toISOString();
    const idx = db.budgets.findIndex((b) => b.userId === userId && b.categoryId === categoryId);
    if (idx !== -1) {
      db.budgets[idx] = { ...db.budgets[idx], dailyLimitPaise, monthlyLimitPaise, updatedAt: now };
      persistLocalDb(db);
      return db.budgets[idx];
    }
    const budget: BudgetRecord = {
      id: generateId(),
      userId,
      categoryId,
      dailyLimitPaise,
      monthlyLimitPaise,
      updatedAt: now,
    };
    db.budgets.push(budget);
    persistLocalDb(db);
    return budget;
  },

  // ---------- GROUPS ----------
  async listGroupsForUser(userId: string, userEmail: string): Promise<GroupRecord[]> {
    const email = userEmail.toLowerCase();
    if (useMongo()) {
      const orConditions: Array<Record<string, unknown>> = [{ userId }];
      if (email) {
        orConditions.push({ email });
      }
      const memberships = await GroupMemberModel.find({
        $or: orConditions,
      }).lean();
      const groupIds = Array.from(new Set(memberships.map((m: any) => String(m.groupId))));
      if (groupIds.length === 0) return [];
      const groups = await GroupModel.find({ _id: { $in: groupIds } }).sort({ createdAt: -1 }).lean();
      return groups.map(mapGroup);
    }
    const db = loadLocalDb();
    const memberGroupIds = new Set(
      db.groupMembers
        .filter((m) => m.userId === userId || (email && m.email && m.email.toLowerCase() === email))
        .map((m) => m.groupId)
    );
    return db.groups
      .filter((g) => memberGroupIds.has(g.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async findGroupById(groupId: string): Promise<GroupRecord | null> {
    if (useMongo()) {
      if (!isValidObjectId(groupId)) return null;
      const doc = await GroupModel.findById(groupId).lean();
      return doc ? mapGroup(doc) : null;
    }
    const db = loadLocalDb();
    return db.groups.find((g) => g.id === groupId) || null;
  },

  async findGroupByInviteCode(code: string): Promise<GroupRecord | null> {
    const upper = code.trim().toUpperCase();
    if (useMongo()) {
      const doc = await GroupModel.findOne({ inviteCode: upper }).lean();
      return doc ? mapGroup(doc) : null;
    }
    const db = loadLocalDb();
    return db.groups.find((g) => g.inviteCode === upper) || null;
  },

  async getGroupMemberForUser(groupId: string, userId: string, userEmail: string): Promise<GroupMemberRecord | null> {
    const email = userEmail.toLowerCase();
    if (useMongo()) {
      if (!isValidObjectId(groupId)) return null;
      const doc = await GroupMemberModel.findOne({
        groupId,
        $or: [{ userId }, ...(email ? [{ email }] : [])],
      }).lean();
      if (doc && !(doc as any).userId) {
        await GroupMemberModel.updateOne({ _id: (doc as any)._id }, { $set: { userId } });
      }
      return doc ? mapGroupMember({ ...doc, userId: (doc as any).userId || userId }) : null;
    }
    const db = loadLocalDb();
    const m = db.groupMembers.find(
      (x) => x.groupId === groupId && (x.userId === userId || (email && x.email.toLowerCase() === email))
    );
    if (m && !m.userId) {
      m.userId = userId;
      persistLocalDb(db);
    }
    return m || null;
  },

  async createGroup(
    creator: UserRecord,
    name: string,
    description: string,
    category = 'General',
    color?: string
  ): Promise<{ group: GroupRecord; member: GroupMemberRecord }> {
    const inviteCode = generateInviteCode();
    const cleanCategory = category.trim() || 'General';
    const cleanColor =
      color && /^#[0-9A-Fa-f]{6}$/.test(color)
        ? color
        : pickDefaultGroupColor(`${name.trim()}-${inviteCode}`);
    if (useMongo()) {
      const groupDoc = await GroupModel.create({
        name: name.trim(),
        description: description.trim(),
        category: cleanCategory,
        color: cleanColor,
        createdBy: creator.id,
        inviteCode,
      });
      const memberDoc = await GroupMemberModel.create({
        groupId: groupDoc._id,
        userId: creator.id,
        name: creator.name,
        email: creator.email,
        role: 'admin',
      });
      return { group: mapGroup(groupDoc), member: mapGroupMember(memberDoc) };
    }
    const db = loadLocalDb();
    const now = new Date().toISOString();
    const group: GroupRecord = {
      id: generateId(),
      name: name.trim(),
      description: description.trim(),
      category: cleanCategory,
      color: cleanColor,
      createdBy: creator.id,
      inviteCode,
      createdAt: now,
    };
    const member: GroupMemberRecord = {
      id: generateId(),
      groupId: group.id,
      userId: creator.id,
      name: creator.name,
      email: creator.email,
      role: 'admin',
      joinedAt: now,
    };
    db.groups.push(group);
    db.groupMembers.push(member);
    persistLocalDb(db);
    return { group, member };
  },

  async updateGroup(
    groupId: string,
    patch: Partial<{ name: string; description: string; category: string; color: string }>
  ): Promise<GroupRecord | null> {
    if (useMongo()) {
      if (!isValidObjectId(groupId)) return null;
      const doc = await GroupModel.findByIdAndUpdate(
        groupId,
        { $set: patch },
        { returnDocument: 'after' }
      ).lean();
      return doc ? mapGroup(doc) : null;
    }
    const db = loadLocalDb();
    const idx = db.groups.findIndex((g) => g.id === groupId);
    if (idx === -1) return null;
    db.groups[idx] = { ...db.groups[idx], ...patch };
    persistLocalDb(db);
    return db.groups[idx];
  },

  async deleteGroup(groupId: string): Promise<boolean> {
    if (useMongo()) {
      if (!isValidObjectId(groupId)) return false;
      const existing = await GroupModel.findById(groupId).lean();
      if (!existing) return false;
      await Promise.all([
        PaymentModel.deleteMany({ groupId }),
        ExpenseSplitModel.deleteMany({ groupId }),
        GroupExpenseModel.deleteMany({ groupId }),
        GroupMemberModel.deleteMany({ groupId }),
      ]);
      await GroupModel.deleteOne({ _id: groupId });
      return true;
    }
    const db = loadLocalDb();
    const before = db.groups.length;
    db.groups = db.groups.filter((g) => g.id !== groupId);
    if (db.groups.length === before) return false;
    db.groupMembers = db.groupMembers.filter((m) => m.groupId !== groupId);
    db.groupExpenses = db.groupExpenses.filter((e) => e.groupId !== groupId);
    db.expenseSplits = db.expenseSplits.filter((s) => s.groupId !== groupId);
    db.payments = db.payments.filter((p) => p.groupId !== groupId);
    persistLocalDb(db);
    return true;
  },

  async listGroupMembers(groupId: string): Promise<GroupMemberRecord[]> {
    if (useMongo()) {
      const docs = await GroupMemberModel.find({ groupId }).sort({ joinedAt: 1 }).lean();
      return docs.map(mapGroupMember);
    }
    const db = loadLocalDb();
    return db.groupMembers
      .filter((m) => m.groupId === groupId)
      .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
  },

  async addGroupMember(
    groupId: string,
    input: { name: string; email: string; userId?: string | null; role?: 'admin' | 'member' }
  ): Promise<GroupMemberRecord> {
    const email = input.email.trim().toLowerCase();
    let linkedUserId = input.userId || null;
    if (!linkedUserId && email) {
      const existingUser = await this.findUserByEmail(email);
      if (existingUser) linkedUserId = existingUser.id;
    }

    if (useMongo()) {
      const doc = await GroupMemberModel.create({
        groupId,
        userId: linkedUserId,
        name: input.name.trim(),
        email,
        role: input.role || 'member',
      });
      return mapGroupMember(doc);
    }
    const db = loadLocalDb();
    const member: GroupMemberRecord = {
      id: generateId(),
      groupId,
      userId: linkedUserId,
      name: input.name.trim(),
      email,
      role: input.role || 'member',
      joinedAt: new Date().toISOString(),
    };
    db.groupMembers.push(member);
    persistLocalDb(db);
    return member;
  },

  async listGroupData(groupId: string): Promise<{
    members: GroupMemberRecord[];
    expenses: GroupExpenseRecord[];
    splits: ExpenseSplitRecord[];
    payments: PaymentRecord[];
  }> {
    if (useMongo()) {
      const [members, expenses, splits, payments] = await Promise.all([
        GroupMemberModel.find({ groupId }).sort({ joinedAt: 1 }).lean(),
        GroupExpenseModel.find({ groupId }).sort({ date: -1, createdAt: -1 }).lean(),
        ExpenseSplitModel.find({ groupId }).lean(),
        PaymentModel.find({ groupId }).sort({ createdAt: -1 }).lean(),
      ]);
      return {
        members: members.map(mapGroupMember),
        expenses: expenses.map(mapGroupExpense),
        splits: splits.map(mapSplit),
        payments: payments.map(mapPayment),
      };
    }
    const db = loadLocalDb();
    return {
      members: db.groupMembers.filter((m) => m.groupId === groupId).sort((a, b) => a.joinedAt.localeCompare(b.joinedAt)),
      expenses: db.groupExpenses
        .filter((e) => e.groupId === groupId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
      splits: db.expenseSplits.filter((s) => s.groupId === groupId),
      payments: db.payments.filter((p) => p.groupId === groupId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  },

  async listGroupsDataMap(groupIds: string[]): Promise<
    Map<
      string,
      {
        members: GroupMemberRecord[];
        expenses: GroupExpenseRecord[];
        splits: ExpenseSplitRecord[];
        payments: PaymentRecord[];
      }
    >
  > {
    const result = new Map<
      string,
      {
        members: GroupMemberRecord[];
        expenses: GroupExpenseRecord[];
        splits: ExpenseSplitRecord[];
        payments: PaymentRecord[];
      }
    >();
    for (const id of groupIds) {
      result.set(id, { members: [], expenses: [], splits: [], payments: [] });
    }
    if (groupIds.length === 0) return result;

    if (useMongo()) {
      const validIds = groupIds.filter(isValidObjectId);
      if (validIds.length === 0) return result;
      const [members, expenses, splits, payments] = await Promise.all([
        GroupMemberModel.find({ groupId: { $in: validIds } }).sort({ joinedAt: 1 }).lean(),
        GroupExpenseModel.find({ groupId: { $in: validIds } }).sort({ date: -1, createdAt: -1 }).lean(),
        ExpenseSplitModel.find({ groupId: { $in: validIds } }).lean(),
        PaymentModel.find({ groupId: { $in: validIds } }).sort({ createdAt: -1 }).lean(),
      ]);
      for (const doc of members) {
        const m = mapGroupMember(doc);
        result.get(m.groupId)?.members.push(m);
      }
      for (const doc of expenses) {
        const e = mapGroupExpense(doc);
        result.get(e.groupId)?.expenses.push(e);
      }
      for (const doc of splits) {
        const s = mapSplit(doc);
        result.get(s.groupId)?.splits.push(s);
      }
      for (const doc of payments) {
        const p = mapPayment(doc);
        result.get(p.groupId)?.payments.push(p);
      }
      return result;
    }

    const idSet = new Set(groupIds);
    const db = loadLocalDb();
    for (const m of db.groupMembers) {
      if (idSet.has(m.groupId)) result.get(m.groupId)?.members.push(m);
    }
    for (const e of db.groupExpenses) {
      if (idSet.has(e.groupId)) result.get(e.groupId)?.expenses.push(e);
    }
    for (const s of db.expenseSplits) {
      if (idSet.has(s.groupId)) result.get(s.groupId)?.splits.push(s);
    }
    for (const p of db.payments) {
      if (idSet.has(p.groupId)) result.get(p.groupId)?.payments.push(p);
    }
    for (const bucket of result.values()) {
      bucket.members.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
      bucket.expenses.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
      bucket.payments.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return result;
  },

  async linkGroupMemberUserId(memberId: string, userId: string): Promise<void> {
    if (useMongo()) {
      if (!isValidObjectId(memberId)) return;
      await GroupMemberModel.updateOne({ _id: memberId }, { $set: { userId } });
      return;
    }
    const db = loadLocalDb();
    const m = db.groupMembers.find((x) => x.id === memberId);
    if (m && !m.userId) {
      m.userId = userId;
      persistLocalDb(db);
    }
  },

  async createGroupExpenseWithSplits(
    input: {
      groupId: string;
      paidByMemberId: string;
      createdByUserId: string;
      title: string;
      description: string;
      amountPaise: number;
      date: string;
      splitType: SplitType;
    },
    splitsInput: Array<{ memberId: string; sharePaise: number }>
  ): Promise<{ expense: GroupExpenseRecord; splits: ExpenseSplitRecord[] }> {
    if (useMongo()) {
      const expDoc = await GroupExpenseModel.create(input);
      const splitDocs = await ExpenseSplitModel.insertMany(
        splitsInput.map((s) => {
          const isPayer = s.memberId === input.paidByMemberId;
          return {
            groupId: input.groupId,
            groupExpenseId: expDoc._id,
            memberId: s.memberId,
            sharePaise: s.sharePaise,
            verifiedPaidPaise: isPayer ? s.sharePaise : 0,
            pendingClaimPaise: 0,
            status: isPayer ? 'paid' : 'unpaid',
          };
        })
      );
      return { expense: mapGroupExpense(expDoc), splits: splitDocs.map(mapSplit) };
    }

    const db = loadLocalDb();
    const expense: GroupExpenseRecord = {
      id: generateId(),
      ...input,
      createdAt: new Date().toISOString(),
    };
    db.groupExpenses.push(expense);
    const splits: ExpenseSplitRecord[] = splitsInput.map((s) => {
      const isPayer = s.memberId === input.paidByMemberId;
      return {
        id: generateId(),
        groupId: input.groupId,
        groupExpenseId: expense.id,
        memberId: s.memberId,
        sharePaise: s.sharePaise,
        verifiedPaidPaise: isPayer ? s.sharePaise : 0,
        pendingClaimPaise: 0,
        status: isPayer ? 'paid' : 'unpaid',
      };
    });
    db.expenseSplits.push(...splits);
    persistLocalDb(db);
    return { expense, splits };
  },

  async updateGroupExpenseWithSplits(
    groupId: string,
    expenseId: string,
    patch: {
      paidByMemberId: string;
      title: string;
      description: string;
      amountPaise: number;
      date: string;
      splitType: SplitType;
    },
    splitsInput: Array<{ memberId: string; sharePaise: number }> | null
  ): Promise<{ expense: GroupExpenseRecord; splits: ExpenseSplitRecord[] } | null> {
    if (useMongo()) {
      if (!isValidObjectId(expenseId)) return null;
      const expDoc = await GroupExpenseModel.findOneAndUpdate(
        { _id: expenseId, groupId },
        { $set: patch },
        { returnDocument: 'after' }
      ).lean();
      if (!expDoc) return null;

      if (splitsInput !== null) {
        await ExpenseSplitModel.deleteMany({ groupId, groupExpenseId: expenseId });
        const splitDocs = await ExpenseSplitModel.insertMany(
          splitsInput.map((s) => {
            const isPayer = s.memberId === patch.paidByMemberId;
            return {
              groupId,
              groupExpenseId: expenseId,
              memberId: s.memberId,
              sharePaise: s.sharePaise,
              verifiedPaidPaise: isPayer ? s.sharePaise : 0,
              pendingClaimPaise: 0,
              status: isPayer ? 'paid' : 'unpaid',
            };
          })
        );
        return { expense: mapGroupExpense(expDoc), splits: splitDocs.map(mapSplit) };
      }

      const existingSplits = await ExpenseSplitModel.find({ groupId, groupExpenseId: expenseId }).lean();
      return { expense: mapGroupExpense(expDoc), splits: existingSplits.map(mapSplit) };
    }

    const db = loadLocalDb();
    const idx = db.groupExpenses.findIndex((e) => e.id === expenseId && e.groupId === groupId);
    if (idx === -1) return null;

    db.groupExpenses[idx] = {
      ...db.groupExpenses[idx],
      ...patch,
    };

    let resultSplits: ExpenseSplitRecord[];
    if (splitsInput !== null) {
      db.expenseSplits = db.expenseSplits.filter(
        (s) => !(s.groupId === groupId && s.groupExpenseId === expenseId)
      );
      resultSplits = splitsInput.map((s) => {
        const isPayer = s.memberId === patch.paidByMemberId;
        return {
          id: generateId(),
          groupId,
          groupExpenseId: expenseId,
          memberId: s.memberId,
          sharePaise: s.sharePaise,
          verifiedPaidPaise: isPayer ? s.sharePaise : 0,
          pendingClaimPaise: 0,
          status: isPayer ? 'paid' : 'unpaid',
        };
      });
      db.expenseSplits.push(...resultSplits);
    } else {
      resultSplits = db.expenseSplits.filter(
        (s) => s.groupId === groupId && s.groupExpenseId === expenseId
      );
    }

    persistLocalDb(db);
    return { expense: db.groupExpenses[idx], splits: resultSplits };
  },

  async findPaymentByIdempotencyKey(key: string): Promise<PaymentRecord | null> {
    if (useMongo()) {
      const doc = await PaymentModel.findOne({ idempotencyKey: key }).lean();
      return doc ? mapPayment(doc) : null;
    }
    const db = loadLocalDb();
    return db.payments.find((p) => p.idempotencyKey === key) || null;
  },

  async findSplitById(groupId: string, splitId: string): Promise<ExpenseSplitRecord | null> {
    if (useMongo()) {
      if (!isValidObjectId(splitId)) return null;
      const doc = await ExpenseSplitModel.findOne({ _id: splitId, groupId }).lean();
      return doc ? mapSplit(doc) : null;
    }
    const db = loadLocalDb();
    return db.expenseSplits.find((s) => s.id === splitId && s.groupId === groupId) || null;
  },

  async findGroupExpenseById(groupId: string, expenseId: string): Promise<GroupExpenseRecord | null> {
    if (useMongo()) {
      if (!isValidObjectId(expenseId)) return null;
      const doc = await GroupExpenseModel.findOne({ _id: expenseId, groupId }).lean();
      return doc ? mapGroupExpense(doc) : null;
    }
    const db = loadLocalDb();
    return db.groupExpenses.find((e) => e.id === expenseId && e.groupId === groupId) || null;
  },

  async findPaymentById(groupId: string, paymentId: string): Promise<PaymentRecord | null> {
    if (useMongo()) {
      if (!isValidObjectId(paymentId)) return null;
      const doc = await PaymentModel.findOne({ _id: paymentId, groupId }).lean();
      return doc ? mapPayment(doc) : null;
    }
    const db = loadLocalDb();
    return db.payments.find((p) => p.id === paymentId && p.groupId === groupId) || null;
  },

  async recomputeSplitTotals(splitId: string, isPayerOwnShare: boolean): Promise<ExpenseSplitRecord | null> {
    if (useMongo()) {
      const split = await ExpenseSplitModel.findById(splitId).lean();
      if (!split) return null;
      const payments = await PaymentModel.find({ splitId }).lean();
      const verifiedPaidPaise = isPayerOwnShare
        ? Number((split as any).sharePaise)
        : payments
            .filter((p: any) => p.status === 'verified')
            .reduce((sum: number, p: any) => sum + Number(p.amountPaise), 0);
      const pendingClaimPaise = payments
        .filter((p: any) => p.status === 'pending_verification')
        .reduce((sum: number, p: any) => sum + Number(p.amountPaise), 0);
      const status = deriveSplitStatus(
        Number((split as any).sharePaise),
        verifiedPaidPaise,
        pendingClaimPaise,
        isPayerOwnShare
      );
      const updated = await ExpenseSplitModel.findByIdAndUpdate(
        splitId,
        { $set: { verifiedPaidPaise, pendingClaimPaise, status } },
        { returnDocument: 'after' }
      ).lean();
      return updated ? mapSplit(updated) : null;
    }

    const db = loadLocalDb();
    const idx = db.expenseSplits.findIndex((s) => s.id === splitId);
    if (idx === -1) return null;
    const split = db.expenseSplits[idx];
    const payments = db.payments.filter((p) => p.splitId === splitId);
    const verifiedPaidPaise = isPayerOwnShare
      ? split.sharePaise
      : payments
          .filter((p) => p.status === 'verified')
          .reduce((sum, p) => sum + p.amountPaise, 0);
    const pendingClaimPaise = payments
      .filter((p) => p.status === 'pending_verification')
      .reduce((sum, p) => sum + p.amountPaise, 0);
    const status = deriveSplitStatus(
      split.sharePaise,
      verifiedPaidPaise,
      pendingClaimPaise,
      isPayerOwnShare
    );
    db.expenseSplits[idx] = { ...split, verifiedPaidPaise, pendingClaimPaise, status };
    persistLocalDb(db);
    return db.expenseSplits[idx];
  },

  async createPayment(input: {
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
  }): Promise<PaymentRecord> {
    if (useMongo()) {
      const doc = await PaymentModel.create(input);
      await this.recomputeSplitTotals(input.splitId, false);
      return mapPayment(doc);
    }
    const db = loadLocalDb();
    const payment: PaymentRecord = {
      id: generateId(),
      ...input,
      createdAt: new Date().toISOString(),
    };
    db.payments.push(payment);
    persistLocalDb(db);
    await this.recomputeSplitTotals(input.splitId, false);
    return payment;
  },

  async updatePaymentStatus(
    groupId: string,
    paymentId: string,
    status: 'verified' | 'rejected',
    verifiedByUserId: string
  ): Promise<{ payment: PaymentRecord; split: ExpenseSplitRecord | null } | null> {
    const now = new Date().toISOString();
    if (useMongo()) {
      const doc = await PaymentModel.findOneAndUpdate(
        { _id: paymentId, groupId },
        { $set: { status, verifiedByUserId, verifiedAt: now } },
        { returnDocument: 'after' }
      ).lean();
      if (!doc) return null;
      const split = await this.recomputeSplitTotals(String((doc as any).splitId), false);
      return { payment: mapPayment(doc), split };
    }
    const db = loadLocalDb();
    const idx = db.payments.findIndex((p) => p.id === paymentId && p.groupId === groupId);
    if (idx === -1) return null;
    db.payments[idx] = {
      ...db.payments[idx],
      status,
      verifiedByUserId,
      verifiedAt: now,
    };
    persistLocalDb(db);
    const split = await this.recomputeSplitTotals(db.payments[idx].splitId, false);
    return { payment: db.payments[idx], split };
  },
};
