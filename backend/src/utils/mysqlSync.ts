import mysql from 'mysql2/promise';
import { env } from '../config/env.ts';
import {
  BudgetModel,
  CategoryModel,
  ExpenseModel,
  GroupModel,
  UserModel,
} from '../models/index.ts';

export function isMysqlConfigured(): boolean {
  return Boolean(env.mysqlUrl);
}

function toSqlDateTime(val: unknown): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(String(val));
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

export async function syncMongoToMysql(): Promise<{
  users: number;
  categories: number;
  expenses: number;
  budgets: number;
  groups: number;
}> {
  if (!env.mysqlUrl) {
    throw new Error('MYSQL_URL is not configured in Vercel environment variables.');
  }

  const conn = await mysql.createConnection(env.mysqlUrl);
  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(160) NOT NULL,
        mobile VARCHAR(32) DEFAULT NULL,
        currency VARCHAR(10) DEFAULT 'INR',
        theme VARCHAR(10) DEFAULT 'light',
        last_login_at DATETIME DEFAULT NULL,
        created_at DATETIME DEFAULT NULL
      )
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        name VARCHAR(100) NOT NULL,
        color VARCHAR(20) NOT NULL,
        is_default TINYINT DEFAULT 0,
        created_at DATETIME DEFAULT NULL
      )
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS expenses (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        category_id VARCHAR(64) NOT NULL,
        amount_rupees DECIMAL(12,2) NOT NULL,
        expense_date DATE NOT NULL,
        description VARCHAR(255) DEFAULT '',
        payment_method VARCHAR(32) NOT NULL,
        created_at DATETIME DEFAULT NULL
      )
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS budgets (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        category_id VARCHAR(64) NOT NULL,
        daily_limit_rupees DECIMAL(12,2) DEFAULT NULL,
        monthly_limit_rupees DECIMAL(12,2) DEFAULT NULL
      )
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS groups_tbl (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        category VARCHAR(60) DEFAULT 'General',
        color VARCHAR(20) DEFAULT '#059669',
        created_by VARCHAR(64) NOT NULL,
        invite_code VARCHAR(20) NOT NULL,
        created_at DATETIME DEFAULT NULL
      )
    `);

    const [users, categories, expenses, budgets, groups] = await Promise.all([
      UserModel.find({}, { name: 1, email: 1, mobile: 1, currency: 1, theme: 1, lastLoginAt: 1, createdAt: 1 }).lean(),
      CategoryModel.find({}).lean(),
      ExpenseModel.find({}).lean(),
      BudgetModel.find({}).lean(),
      GroupModel.find({}).lean(),
    ]);

    await conn.beginTransaction();
    try {
      await conn.query('DELETE FROM expenses');
      await conn.query('DELETE FROM budgets');
      await conn.query('DELETE FROM categories');
      await conn.query('DELETE FROM groups_tbl');
      await conn.query('DELETE FROM users');

      for (const u of users as any[]) {
        await conn.query(
          'INSERT INTO users (id, name, email, mobile, currency, theme, last_login_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            String(u._id),
            String(u.name || ''),
            String(u.email || ''),
            String(u.mobile || ''),
            String(u.currency || 'INR'),
            String(u.theme || 'light'),
            toSqlDateTime(u.lastLoginAt),
            toSqlDateTime(u.createdAt),
          ]
        );
      }

      for (const c of categories as any[]) {
        await conn.query(
          'INSERT INTO categories (id, user_id, name, color, is_default, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [
            String(c._id),
            String(c.userId),
            String(c.name || ''),
            String(c.color || '#059669'),
            c.isDefault ? 1 : 0,
            toSqlDateTime(c.createdAt),
          ]
        );
      }

      for (const e of expenses as any[]) {
        await conn.query(
          'INSERT INTO expenses (id, user_id, category_id, amount_rupees, expense_date, description, payment_method, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            String(e._id),
            String(e.userId),
            String(e.categoryId),
            Number((Number(e.amountPaise || 0) / 100).toFixed(2)),
            String(e.date),
            String(e.description || ''),
            String(e.paymentMethod || 'UPI'),
            toSqlDateTime(e.createdAt),
          ]
        );
      }

      for (const b of budgets as any[]) {
        await conn.query(
          'INSERT INTO budgets (id, user_id, category_id, daily_limit_rupees, monthly_limit_rupees) VALUES (?, ?, ?, ?, ?)',
          [
            String(b._id),
            String(b.userId),
            String(b.categoryId),
            b.dailyLimitPaise != null ? Number((Number(b.dailyLimitPaise) / 100).toFixed(2)) : null,
            b.monthlyLimitPaise != null ? Number((Number(b.monthlyLimitPaise) / 100).toFixed(2)) : null,
          ]
        );
      }

      for (const g of groups as any[]) {
        await conn.query(
          'INSERT INTO groups_tbl (id, name, category, color, created_by, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            String(g._id),
            String(g.name || ''),
            String(g.category || 'General'),
            String(g.color || '#059669'),
            String(g.createdBy),
            String(g.inviteCode || ''),
            toSqlDateTime(g.createdAt),
          ]
        );
      }

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    }

    return {
      users: users.length,
      categories: categories.length,
      expenses: expenses.length,
      budgets: budgets.length,
      groups: groups.length,
    };
  } finally {
    await conn.end();
  }
}
