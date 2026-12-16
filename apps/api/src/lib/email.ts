/**
 * Transactional email sender — Zoho CPaaS (formerly ZeptoMail).
 *
 * API: POST https://cpaas.zoho.com/v1.1/email
 * Auth: Authorization: Zoho-enczapikey <API_KEY>
 * Body: { from: {address}, to: [{email_address: {address}}], subject, htmlbody }
 *
 * Env (secrets, never committed):
 *   ZOHO_CPAAS_API_KEY  — Zoho CPaaS API key (enczapikey)
 *   ZOHO_FROM           — verified sender address on your domain
 *   ZOHO_CPAAS_BASE     — optional override (default https://cpaas.zoho.com)
 *
 * Without config the client is a log-only stub so forgot-password still
 * works end-to-end in dev/tests. By default it NEVER logs the reset token/URL
 * or the recipient — only that the mail was not delivered (see
 * createConsoleEmailClient). Token logging is a dev-only opt-in
 * (ALLOW_EMAIL_STUB_LOG=true); kabhi production me mat set karna.
 * Set the two secrets and real mail flows automatically — no code change.
 */

export interface EmailEnv {
  ZOHO_CPAAS_API_KEY?: string;
  ZOHO_FROM?: string;
  ZOHO_CPAAS_BASE?: string;
  /** Cloudflare Email Service binding (wrangler [[send_email]]); Zoho na ho to fallback. */
  SEND_EMAIL?: { send(message: any): Promise<unknown> };
  /** Public web origin used to build reset links. */
  APP_ORIGIN?: string;
}

export interface PasswordResetMail {
  to: string;
  schoolName: string;
  resetUrl: string;
}

export interface EmailClient {
  sendPasswordReset(mail: PasswordResetMail): Promise<{ sent: boolean; reason?: string }>;
}

const DEFAULT_CPAAS_BASE = 'https://cpaas.zoho.com';

export function isEmailConfigured(env: EmailEnv): boolean {
  return Boolean(env.ZOHO_CPAAS_API_KEY?.trim() && env.ZOHO_FROM?.trim());
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function passwordResetHtml(mail: PasswordResetMail): string {
  const school = escapeHtml(mail.schoolName);
  const url = escapeHtml(mail.resetUrl);
  return `<!doctype html>
<html lang="hi"><head><meta charset="utf-8"></head>
<body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#172a4a;background:#f2f5fa;margin:0;padding:24px">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e3eaf4;border-radius:16px;padding:28px">
    <div style="font-size:12px;letter-spacing:.14em;color:#b45309;font-weight:700">प्रज्ञा मित्र · PRAGYA MITRA</div>
    <h1 style="font-size:22px;margin:10px 0 8px">पासवर्ड रीसेट करें</h1>
    <p style="font-size:14px;line-height:1.6;color:#475569">
      नमस्ते,<br><br>
      <strong style="color:#172a4a">${school}</strong> के लिए पासवर्ड रीसेट का अनुरोध मिला है।
      नीचे दिए बटन से <strong>1 घंटे के अंदर</strong> नया पासवर्ड सेट करें:
    </p>
    <p style="margin:20px 0">
      <a href="${url}" style="display:inline-block;background:#f59e0b;color:#0b1626;font-weight:700;font-size:14px;text-decoration:none;padding:12px 22px;border-radius:12px">पासवर्ड रीसेट करें</a>
    </p>
    <p style="font-size:12px;line-height:1.6;color:#94a3b8;word-break:break-all">
      अगर बटन काम न करे तो यह लिंक खोलें:<br>${url}
    </p>
    <p style="font-size:13px;line-height:1.6;color:#475569;border-top:1px solid #e3eaf4;padding-top:14px;margin-top:18px">
      अगर आपने यह अनुरोध नहीं किया, तो इस ईमेल को अनदेखा करें — आपका पासवर्ड नहीं बदलेगा।<br>
      — प्रज्ञा मित्र टीम
    </p>
  </div>
</body></html>`;
}

export function createEmailClient(env: EmailEnv, override?: EmailClient | null): EmailClient | null {
  if (override !== undefined) return override;
  if (isEmailConfigured(env)) return createZohoEmailClient(env);
  // Zoho CPaaS secrets na hon to Cloudflare Email Service binding try karo
  // (sending domain onboard hona chahiye) — warna caller stub par girta hai.
  if (env.SEND_EMAIL && typeof env.SEND_EMAIL.send === 'function') {
    return createCloudflareEmailClient(env.SEND_EMAIL);
  }
  return null;
}

function createCloudflareEmailClient(binding: { send(message: any): Promise<unknown> }): EmailClient {
  return {
    async sendPasswordReset(mail) {
      const subject = 'प्रज्ञा मित्र — पासवर्ड रीसेट करें';
      try {
        await binding.send({
          from: { email: 'noreply@school.nasven.com', name: 'Pragya Mitra' },
          to: mail.to,
          subject,
          html: passwordResetHtml(mail),
          text: `${mail.schoolName} के लिए पासवर्ड रीसेट लिंक (1 घंटे मान्य): ${mail.resetUrl}`,
        });
        return { sent: true };
      } catch (error) {
        console.warn('Cloudflare Email Service failed:', error);
        return { sent: false, reason: 'network' };
      }
    },
  };
}

function createZohoEmailClient(env: EmailEnv): EmailClient {

  const apiKey = env.ZOHO_CPAAS_API_KEY!.trim();
  const from = env.ZOHO_FROM!.trim();
  const base = (env.ZOHO_CPAAS_BASE?.trim() || DEFAULT_CPAAS_BASE).replace(/\/+$/, '');

  return {
    async sendPasswordReset(mail) {
      const subject = 'प्रज्ञा मित्र — पासवर्ड रीसेट करें';
      try {
        const response = await fetch(`${base}/v1.1/email`, {
          method: 'POST',
          headers: {
            Authorization: `Zoho-enczapikey ${apiKey}`,
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: { address: from },
            to: [{ email_address: { address: mail.to } }],
            subject,
            htmlbody: passwordResetHtml(mail),
          }),
          // Never let a slow provider stall the request (handler runs in waitUntil anyway).
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          console.warn('Zoho CPaaS mail failed:', response.status, detail.slice(0, 300));
          return { sent: false, reason: 'api_error' };
        }
        return { sent: true };
      } catch (error) {
        console.warn('Zoho CPaaS mail crashed:', error);
        return { sent: false, reason: 'network' };
      }
    },
  };
}

/**
 * Stub used when Zoho CPaaS is not configured.
 *
 * Default: reset token/URL aur recipient email kabhi log NAHI hota — sirf
 * school naam ke saath "not delivered" note jata hai, taaki production logs
 * me koi live reset link leak na ho.
 *
 * Dev opt-in: `allowTokenLog: true` par hi purana link-wala log hota hai.
 * Ye dev-only hai — kabhi production me mat set karna (app.ts env
 * ALLOW_EMAIL_STUB_LOG === 'true' se isse jodta hai).
 */
export function createConsoleEmailClient(options?: { allowTokenLog?: boolean }): EmailClient {
  const allowTokenLog = options?.allowTokenLog ?? false;
  return {
    async sendPasswordReset(mail) {
      if (allowTokenLog) {
        // dev-only, kabhi production me mat set karna
        console.info(
          `[email-stub] password reset for ${mail.to} (${mail.schoolName}): ${mail.resetUrl}`
        );
      } else {
        console.info(
          `[email-stub] password reset email NOT delivered (Zoho CPaaS not configured) for school ${mail.schoolName}`
        );
      }
      return { sent: true, reason: 'stub' };
    },
  };
}

export function buildResetUrl(appOrigin: string | undefined, token: string): string {
  const origin = (appOrigin?.trim() || 'https://school.nasven.com').replace(/\/+$/, '');
  return `${origin}/?reset_token=${encodeURIComponent(token)}`;
}
