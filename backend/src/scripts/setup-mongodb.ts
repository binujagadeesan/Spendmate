import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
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

dotenv.config();

const args = new Set(process.argv.slice(2));
const shouldDropSample = args.has('--drop-sample-mflix');
const shouldImportLocal = args.has('--import-local');

const mongoUri = (process.env.MONGODB_URI || '').trim();
if (!mongoUri) {
  console.error('[SpendMate] MONGODB_URI is missing. Add it to c:\\spendmate\\.env first.');
  process.exit(1);
}

const MODELS = [
  UserModel,
  CategoryModel,
  ExpenseModel,
  BudgetModel,
  GroupModel,
  GroupMemberModel,
  GroupExpenseModel,
  ExpenseSplitModel,
  PaymentModel,
];

function toObjectId(id: string | null | undefined): mongoose.Types.ObjectId | null {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) return null;
  return new mongoose.Types.ObjectId(id);
}

async function upsertMany(
  model: mongoose.Model<any>,
  docs: Array<Record<string, any>>
): Promise<number> {
  if (docs.length === 0) return 0;
  const ops = docs.map((doc) => ({
    updateOne: {
      filter: { _id: doc._id },
      update: { $set: doc },
      upsert: true,
    },
  }));
  await model.bulkWrite(ops, { ordered: false });
  return docs.length;
}

async function main() {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 8000 });
  const dbName = mongoose.connection.name;
  console.log(`[SpendMate] Connected to database "${dbName}".`);

  if (shouldDropSample) {
    const client = mongoose.connection.getClient();
    const admin = client.db().admin();
    const { databases } = await admin.listDatabases();
    if (databases.some((d) => d.name === 'sample_mflix')) {
      await client.db('sample_mflix').dropDatabase();
      console.log('[SpendMate] Dropped "sample_mflix" database.');
    } else {
      console.log('[SpendMate] "sample_mflix" database not found (already removed).');
    }
  }

  // Ensure all 9 collections and their indexes exist in MongoDB Atlas.
  for (const model of MODELS) {
    try {
      await model.createCollection();
    } catch (err: any) {
      if (err?.codeName !== 'NamespaceExists') throw err;
    }
    await model.syncIndexes();
    console.log(`[SpendMate] Ready collection: ${model.collection.name}`);
  }

  if (shouldImportLocal) {
    const dataFile = path.resolve(process.cwd(), '.data', 'spendmate.json');
    if (!fs.existsSync(dataFile)) {
      console.log('[SpendMate] No local .data/spendmate.json found; skipped import.');
    } else {
      const db = JSON.parse(fs.readFileSync(dataFile, 'utf-8'));

      const usersCount = await upsertMany(
        UserModel,
        (db.users || []).map((u: any) => ({
          _id: toObjectId(u.id),
          name: u.name,
          email: String(u.email).toLowerCase(),
          passwordHash: u.passwordHash,
          currency: u.currency || 'INR',
          theme: u.theme === 'dark' ? 'dark' : 'light',
          resetTokenHash: u.resetTokenHash ?? null,
          resetTokenExpiresAt: u.resetTokenExpiresAt ? new Date(u.resetTokenExpiresAt) : null,
          createdAt: u.createdAt ? new Date(u.createdAt) : new Date(),
        }))
      );

      const categoriesCount = await upsertMany(
        CategoryModel,
        (db.categories || []).map((c: any) => ({
          _id: toObjectId(c.id),
          userId: toObjectId(c.userId),
          name: c.name,
          color: c.color || '#059669',
          isDefault: Boolean(c.isDefault),
          createdAt: c.createdAt ? new Date(c.createdAt) : new Date(),
        }))
      );

      const expensesCount = await upsertMany(
        ExpenseModel,
        (db.expenses || []).map((e: any) => ({
          _id: toObjectId(e.id),
          userId: toObjectId(e.userId),
          categoryId: toObjectId(e.categoryId),
          amountPaise: e.amountPaise,
          date: e.date,
          description: e.description || '',
          paymentMethod: e.paymentMethod,
          createdAt: e.createdAt ? new Date(e.createdAt) : new Date(),
          updatedAt: e.updatedAt ? new Date(e.updatedAt) : new Date(),
        }))
      );

      const budgetsCount = await upsertMany(
        BudgetModel,
        (db.budgets || []).map((b: any) => ({
          _id: toObjectId(b.id),
          userId: toObjectId(b.userId),
          categoryId: toObjectId(b.categoryId),
          dailyLimitPaise: b.dailyLimitPaise ?? null,
          monthlyLimitPaise: b.monthlyLimitPaise ?? null,
          updatedAt: b.updatedAt ? new Date(b.updatedAt) : new Date(),
        }))
      );

      const groupsCount = await upsertMany(
        GroupModel,
        (db.groups || []).map((g: any) => ({
          _id: toObjectId(g.id),
          name: g.name,
          description: g.description || '',
          createdBy: toObjectId(g.createdBy),
          inviteCode: String(g.inviteCode).toUpperCase(),
          createdAt: g.createdAt ? new Date(g.createdAt) : new Date(),
        }))
      );

      const membersCount = await upsertMany(
        GroupMemberModel,
        (db.groupMembers || []).map((m: any) => ({
          _id: toObjectId(m.id),
          groupId: toObjectId(m.groupId),
          userId: toObjectId(m.userId),
          name: m.name,
          email: m.email ? String(m.email).toLowerCase() : '',
          role: m.role === 'admin' ? 'admin' : 'member',
          joinedAt: m.joinedAt ? new Date(m.joinedAt) : new Date(),
        }))
      );

      const groupExpensesCount = await upsertMany(
        GroupExpenseModel,
        (db.groupExpenses || []).map((ge: any) => ({
          _id: toObjectId(ge.id),
          groupId: toObjectId(ge.groupId),
          paidByMemberId: toObjectId(ge.paidByMemberId),
          createdByUserId: toObjectId(ge.createdByUserId),
          title: ge.title,
          description: ge.description || '',
          amountPaise: ge.amountPaise,
          date: ge.date,
          splitType: ge.splitType === 'custom' ? 'custom' : 'equal',
          createdAt: ge.createdAt ? new Date(ge.createdAt) : new Date(),
        }))
      );

      const splitsCount = await upsertMany(
        ExpenseSplitModel,
        (db.expenseSplits || []).map((s: any) => ({
          _id: toObjectId(s.id),
          groupId: toObjectId(s.groupId),
          groupExpenseId: toObjectId(s.groupExpenseId),
          memberId: toObjectId(s.memberId),
          sharePaise: s.sharePaise,
          verifiedPaidPaise: s.verifiedPaidPaise ?? 0,
          pendingClaimPaise: s.pendingClaimPaise ?? 0,
          status: s.status || 'unpaid',
        }))
      );

      const paymentsCount = await upsertMany(
        PaymentModel,
        (db.payments || []).map((p: any) => ({
          _id: toObjectId(p.id),
          groupId: toObjectId(p.groupId),
          groupExpenseId: toObjectId(p.groupExpenseId),
          splitId: toObjectId(p.splitId),
          fromMemberId: toObjectId(p.fromMemberId),
          toMemberId: toObjectId(p.toMemberId),
          amountPaise: p.amountPaise,
          method: p.method,
          referenceId: p.referenceId || '',
          note: p.note || '',
          status: p.status || 'pending_verification',
          idempotencyKey: p.idempotencyKey,
          recordedByUserId: toObjectId(p.recordedByUserId),
          verifiedByUserId: toObjectId(p.verifiedByUserId),
          verifiedAt: p.verifiedAt ? new Date(p.verifiedAt) : null,
          createdAt: p.createdAt ? new Date(p.createdAt) : new Date(),
        }))
      );

      console.log('[SpendMate] Imported local records:', {
        users: usersCount,
        categories: categoriesCount,
        expenses: expensesCount,
        budgets: budgetsCount,
        groups: groupsCount,
        groupmembers: membersCount,
        groupexpenses: groupExpensesCount,
        expensesplits: splitsCount,
        payments: paymentsCount,
      });
    }
  }

  await mongoose.disconnect();
  console.log('[SpendMate] Done.');
}

main().catch(async (err) => {
  console.error('[SpendMate] Setup failed:', (err as Error).message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
