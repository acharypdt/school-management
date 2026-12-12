/**
 * App-level URL config. Ek hi jagah se poora branding/domain control hota hai,
 * taaki domain badalne par UI me kahin purana naam na reh jaye.
 *
 * Public school URLs are Zoho-style path handles on the apex domain:
 *   https://school.nasven.com/@yagya-ashram
 * No wildcard subdomain / extra TLS certificate needed — the apex cert
 * covers every school. Legacy `?school=<subdomain>` links also keep working
 * (page boot reads both), and subdomain hosts still resolve via the proxy
 * Worker for anyone who already shared them.
 */

const configured = process.env.NEXT_PUBLIC_APP_ORIGIN?.trim() ?? '';

export const APP_ORIGIN = (configured || 'https://school.nasven.com').replace(/\/+$/, '');

/** Host only, e.g. `school.nasven.com` — UI labels ke liye. */
export const APP_HOST = APP_ORIGIN.replace(/^https?:\/\//, '');

/** Working public link for a school: Zoho-style `@handle` path on the apex. */
export function schoolUrl(subdomain: string): string {
  return `${APP_ORIGIN}/@${encodeURIComponent(subdomain)}`;
}

/** Short label shown in the UI, e.g. `school.nasven.com/@yagya-ashram`. */
export function schoolLabel(subdomain: string): string {
  return `${APP_HOST}/@${subdomain}`;
}

/**
 * Resolve the school handle from the current URL, in priority order:
 *  1. Path handle: `/@<subdomain>` (canonical, Zoho-style)
 *  2. Legacy query: `?school=<subdomain>`
 * Returns '' when neither is present (caller then falls back to saved/host).
 */
export function schoolFromPath(pathname: string): string {
  const match = /^\/@([a-z0-9][a-z0-9-]*)\/?$/i.exec(pathname);
  return match ? match[1].toLowerCase() : '';
}
