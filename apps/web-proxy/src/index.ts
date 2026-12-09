/**
 * Tenant subdomain proxy: `vidyamandir.school.nasven.com` jaisi har school ko
 * apna address deta hai.
 *
 * Cloudflare Pages wildcard custom domains support nahi karta, isliye ye chhota
 * Worker `*.school.nasven.com/*` route par chalta hai aur request ko Pages
 * deployment par forward karta hai. API ka hostname (`api.…`) isse alag rehta
 * hai — us par apna custom domain laga hua hai.
 */

export interface Env {
  PAGES_ORIGIN: string;
  /** Optional: comma separated hostnames jo proxy ko bypass karein. */
  RESERVED_HOSTS?: string;
}

const DEFAULT_PAGES_ORIGIN = 'https://pragya-mitra-web.pages.dev';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const hostname = url.hostname.toLowerCase();

    // Safety: api.* (aur koi reserved host) proxy se nahi guzarna chahiye.
    const reserved = (env.RESERVED_HOSTS ?? 'api')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    if (reserved.some((prefix) => hostname === prefix || hostname.startsWith(`${prefix}.`))) {
      return new Response('Not found', { status: 404 });
    }

    const pagesOrigin = (env.PAGES_ORIGIN || DEFAULT_PAGES_ORIGIN).replace(/\/+$/, '');
    const target = new URL(`${pagesOrigin}${url.pathname}${url.search}`);

    const upstream = await fetch(target.toString(), {
      method: request.method,
      headers: request.headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'manual',
    });

    // Body ko naya Response me daalte hain taaki Host header leak na ho.
    const response = new Response(upstream.body, upstream);
    response.headers.set('x-tenant-host', hostname);
    return response;
  },
};
