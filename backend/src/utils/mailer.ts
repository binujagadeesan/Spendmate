import nodemailer from 'nodemailer';
import { env } from '../config/env.ts';

export function isEmailConfigured(): boolean {
  return Boolean(env.resendApiKey || (env.smtpUser && env.smtpPass));
}

export async function sendPasswordResetEmail(options: {
  to: string;
  name: string;
  resetUrl: string;
}): Promise<boolean> {
  if (!isEmailConfigured()) {
    return false;
  }

  const transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });

  const from = env.smtpFrom || `SpendMate <${env.smtpUser}>`;
  const safeName = options.name.trim() || 'there';
  const subject = 'Reset your SpendMate password';
  const text = [
    `Hi ${safeName},`,
    '',
    'We received a request to reset your SpendMate password.',
    'Click the link below to set a new password (valid for 15 minutes):',
    '',
    options.resetUrl,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');
  const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #f3faf5; border: 1px solid #b7dec0; border-radius: 14px;">
        <h2 style="margin: 0 0 12px; color: #065f46; font-size: 20px;">Reset your SpendMate password</h2>
        <p style="margin: 0 0 16px; color: #1e293b; font-size: 14px; line-height: 1.5;">
          Hi ${safeName.replace(/[<>]/g, '')}, we received a request to reset your SpendMate password. Click the button below to choose a new password. This link expires in <strong>15 minutes</strong>.
        </p>
        <p style="margin: 24px 0;">
          <a href="${options.resetUrl}" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 10px;">
            Reset password
          </a>
        </p>
        <p style="margin: 0 0 8px; color: #64748b; font-size: 12px;">
          Or copy and paste this link into your browser:
        </p>
        <p style="margin: 0 0 16px; color: #047857; font-size: 12px; word-break: break-all;">
          ${options.resetUrl}
        </p>
        <p style="margin: 0; color: #64748b; font-size: 12px;">
          If you did not request this, you can safely ignore this email.
        </p>
      </div>
    `;

  if (env.resendApiKey) {
    const resendFrom = env.resendFrom || 'SpendMate <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: resendFrom,
        to: [options.to],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Resend API error ${res.status}: ${errText}`);
    }
    return true;
  }

  await transporter.sendMail({
    from,
    to: options.to,
    subject,
    text,
    html,
  });

  return true;
}
