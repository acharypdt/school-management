/**
 * WhatsApp Cloud API sender.
 *
 * Honest note about the 24-hour window: Meta only allows free-form text
 * messages to a recipient within 24 hours of their last message to you.
 * Outside that window you must send an approved message *template*. This
 * module sends text, which works for testing and for a school that has just
 * messaged you. Before going live, create a template (e.g. "new_admission_enquiry"
 * with three body parameters) and switch TEMPLATE mode on.
 */

export interface WhatsAppResult {
  sent: boolean;
  reason?: 'not_configured' | 'no_recipient' | 'api_error';
  error?: string;
}

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION ?? 'v21.0';

export function isWhatsAppConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

/** Strips formatting and keeps digits only — the Cloud API rejects "+91 98765 43210". */
export function normalizeWhatsAppNumber(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function buildEnquiryMessage(input: {
  schoolName: string;
  studentName: string;
  className: string;
  phone: string;
  referenceNumber: string;
}): string {
  return [
    `नई एडमिशन एन्क्वायरी — ${input.schoolName}`,
    ``,
    `छात्र: ${input.studentName}`,
    `कक्षा: ${input.className || '—'}`,
    `फ़ोन: ${input.phone}`,
    `संदर्भ: ${input.referenceNumber}`,
  ].join('\n');
}

export async function sendWhatsAppText(to: string, body: string): Promise<WhatsAppResult> {
  if (!isWhatsAppConfigured()) {
    return { sent: false, reason: 'not_configured' };
  }
  const recipient = normalizeWhatsAppNumber(to);
  if (recipient.length < 10) {
    return { sent: false, reason: 'no_recipient' };
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'text',
          text: { preview_url: false, body },
        }),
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
}
