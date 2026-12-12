/**
 * WhatsApp Cloud API sender (Graph API).
 *
 * Meta ka niyam: free-form text sirf tab bhej sakte hain jab recipient ne pichhle
 * 24 ghante me aapko message kiya ho. Us window ke bahar approved *template*
 * chahiye. Isliye:
 *   - `WHATSAPP_TEMPLATE_NAME` set ho to template bhejte hain (production default),
 *   - warna plain text (testing aur 24-hour window ke andar kaam karta hai).
 */

export type WhatsAppSendReason =
  | 'not_configured'
  | 'no_recipient'
  | 'api_error'
  | 'template_missing';

export interface WhatsAppSendResult {
  sent: boolean;
  reason?: WhatsAppSendReason;
  error?: string;
}

export interface WhatsAppNotificationPayload {
  /** Poora message text (text-mode aur logs ke liye). */
  body: string;
  studentName: string;
  className: string;
  referenceNumber: string;
}

export interface WhatsAppClient {
  send(to: string, payload: WhatsAppNotificationPayload): Promise<WhatsAppSendResult>;
}

export interface WhatsAppEnv {
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_GRAPH_VERSION?: string;
  WHATSAPP_TEMPLATE_NAME?: string;
  WHATSAPP_TEMPLATE_LANG?: string;
}

/** Cloud API sirf digits leta hai — "+91 98765 43210" reject hota hai. */
export function normalizeWhatsAppNumber(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function isWhatsAppConfigured(env: WhatsAppEnv): boolean {
  return Boolean(env.WHATSAPP_TOKEN?.trim() && env.WHATSAPP_PHONE_NUMBER_ID?.trim());
}

/**
 * Configured hone par client deta hai, warna null — taaki caller ko branch
 * karne ki zaroorat na pade aur bina credentials ke app chalta rahe.
 */
export function createWhatsAppClient(env: WhatsAppEnv): WhatsAppClient | null {
  if (!isWhatsAppConfigured(env)) return null;

  const token = env.WHATSAPP_TOKEN!.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID!.trim();
  const version = env.WHATSAPP_GRAPH_VERSION?.trim() || 'v21.0';
  const templateName = env.WHATSAPP_TEMPLATE_NAME?.trim();
  const templateLang = env.WHATSAPP_TEMPLATE_LANG?.trim() || 'hi';

  return {
    async send(to, payload) {
      const recipient = normalizeWhatsAppNumber(to);
      if (recipient.length < 10) {
        return { sent: false, reason: 'no_recipient' };
      }

      const body = templateName
        ? {
            messaging_product: 'whatsapp',
            to: recipient,
            type: 'template',
            template: {
              name: templateName,
              language: { code: templateLang },
              components: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: payload.studentName },
                    { type: 'text', text: payload.className },
                    { type: 'text', text: payload.referenceNumber },
                  ],
                },
              ],
            },
          }
        : {
            messaging_product: 'whatsapp',
            to: recipient,
            type: 'text',
            text: { preview_url: false, body: payload.body },
          };

      try {
        const response = await fetch(
          `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
          {
            method: 'POST',
            headers: {
              authorization: `Bearer ${token}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify(body),
            // Never let a slow Meta response stall the inquiry request.
            signal: AbortSignal.timeout(5000),
          }
        );

        if (!response.ok) {
          const detail = await response.text();
          return { sent: false, reason: 'api_error', error: detail.slice(0, 500) };
        }
        return { sent: true };
      } catch (error) {
        return {
          sent: false,
          reason: 'api_error',
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  };
}
