import { afterEach, describe, expect, it, vi } from 'vitest';
import { createConsoleEmailClient, createEmailClient, passwordResetHtml } from '../lib/email';

describe('Zoho CPaaS email client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends to POST /v1.1/email with Zoho-enczapikey auth and CPaaS body shape', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { status: 'success' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const client = createEmailClient({
      ZOHO_CPAAS_API_KEY: 'test-enczapikey',
      ZOHO_FROM: 'no-reply@school.nasven.com',
    });
    expect(client).not.toBeNull();

    const result = await client!.sendPasswordReset({
      to: 'principal@school.example.com',
      schoolName: 'टेस्ट स्कूल',
      resetUrl: 'https://school.nasven.com/?reset_token=abc123',
    });
    expect(result.sent).toBe(true);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const [url, init] = call;
    expect(url).toBe('https://cpaas.zoho.com/v1.1/email');
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Zoho-enczapikey test-enczapikey');
    expect(headers.Accept).toBe('application/json');
    expect(headers['Content-Type']).toBe('application/json');

    const body = JSON.parse(String(init.body)) as {
      from: { address: string };
      to: Array<{ email_address: { address: string } }>;
      subject: string;
      htmlbody: string;
    };
    expect(body.from.address).toBe('no-reply@school.nasven.com');
    expect(body.to).toEqual([{ email_address: { address: 'principal@school.example.com' } }]);
    expect(body.subject).toContain('पासवर्ड');
    expect(body.htmlbody).toContain('https://school.nasven.com/?reset_token=abc123');
    expect(body.htmlbody).toContain('टेस्ट स्कूल');
  });

  it('returns null when CPaaS is not configured (stub fallback in app)', () => {
    expect(createEmailClient({})).toBeNull();
    expect(createEmailClient({ ZOHO_CPAAS_API_KEY: 'only-key' })).toBeNull();
    expect(createEmailClient({ ZOHO_FROM: 'only-from@x.com' })).toBeNull();
  });

  it('falls back to Cloudflare SEND_EMAIL binding when Zoho is not configured', async () => {
    const sent: any[] = [];
    const client = createEmailClient({
      SEND_EMAIL: {
        send: async (message: any) => {
          sent.push(message);
          return { id: 'test-id' };
        },
      },
    });
    expect(client).not.toBeNull();

    const result = await client!.sendPasswordReset({
      to: 'principal@school.example.com',
      schoolName: 'टेस्ट स्कूल',
      resetUrl: 'https://school.nasven.com/?reset_token=abc123',
    });
    expect(result.sent).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('principal@school.example.com');
    expect(sent[0].subject).toContain('पासवर्ड रीसेट');
    expect(sent[0].html).toContain('reset_token=abc123');
  });

  it('console stub does NOT log reset token/url by default', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const token = 'super-secret-reset-token-xyz';
    const resetUrl = `https://school.nasven.com/?reset_token=${token}`;

    const result = await createConsoleEmailClient().sendPasswordReset({
      to: 'principal@school.example.com',
      schoolName: 'टेस्ट स्कूल',
      resetUrl,
    });

    expect(result.sent).toBe(true);
    const logged = infoSpy.mock.calls.flat().join(' ');
    expect(logged).not.toContain(token);
    expect(logged).not.toContain(resetUrl);
    expect(logged).not.toContain('reset_token=');
    expect(logged).not.toContain('principal@school.example.com');
    expect(logged).toContain('NOT delivered');
    expect(logged).toContain('टेस्ट स्कूल');
  });

  it('console stub logs the reset link only with allowTokenLog (dev opt-in)', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const token = 'super-secret-reset-token-xyz';
    const resetUrl = `https://school.nasven.com/?reset_token=${token}`;

    const result = await createConsoleEmailClient({ allowTokenLog: true }).sendPasswordReset({
      to: 'principal@school.example.com',
      schoolName: 'टेस्ट स्कूल',
      resetUrl,
    });

    expect(result.sent).toBe(true);
    const logged = infoSpy.mock.calls.flat().join(' ');
    expect(logged).toContain(resetUrl);
    expect(logged).toContain(token);
  });

  it('escapes HTML in school name inside reset mail', () => {
    const html = passwordResetHtml({
      to: 'a@b.com',
      schoolName: '<script>alert(1)</script>',
      resetUrl: 'https://example.com/?reset_token=t1',
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
