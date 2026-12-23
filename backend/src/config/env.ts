import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

// Read JWT signing secret from env; fall back to an ephemeral in-memory secret
// so preview environments boot safely without hardcoded literals.
const ephemeralSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim() || ephemeralSecret,
  jwtExpiresIn: '7d',
  corsOrigin: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  appUrl: (process.env.APP_URL || '').trim(),
  adminKey: (process.env.ADMIN_KEY || '').trim(),
  adminUsername: (process.env.ADMIN_USERNAME || '').trim(),
  adminPassword: (process.env.ADMIN_PASSWORD || '').trim(),
  smtpHost: (process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
  smtpPort: Number(process.env.SMTP_PORT) || 465,
  smtpUser: (process.env.SMTP_USER || '').trim(),
  smtpPass: (process.env.SMTP_PASS || '').replace(/\s+/g, '').trim(),
  smtpFrom: (process.env.SMTP_FROM || '').trim(),
  resendApiKey: (process.env.RESEND_API_KEY || process.env.secret || '').trim(),
  resendFrom: (process.env.RESEND_FROM || '').trim(),
  mysqlUrl: (process.env.MYSQL_URL || '').trim(),
};
