/**
 * App-level URL config. Ek hi jagah se poora branding/domain control hota hai,
 * taaki domain badalne par UI me kahin purana naam na reh jaye.
 */

const configured = process.env.NEXT_PUBLIC_APP_ORIGIN?.trim() ?? '';

export const APP_ORIGIN = (configured || 'https://school.nasven.com').replace(/\/+$/, '');

/** Host only, e.g. `school.nasven.com` — UI labels ke liye. */
export const APP_HOST = APP_ORIGIN.replace(/^https?:\/\//, '');

/**
 * Per-school subdomains tabhi use hote hain jab:
 *   1. `NEXT_PUBLIC_TENANT_SUBDOMAINS=true` ho, aur
 *   2. wildcard host ka TLS certificate ready ho (Cloudflare ACM / Total TLS).
 * Warna working `?school=` link dikhta hai — toota hua link kabhi nahi.
 */
const subdomainsEnabled =
  (process.env.NEXT_PUBLIC_TENANT_SUBDOMAINS ?? '').trim().toLowerCase() === 'true';

function supportsSubdomains(): boolean {
  if (!subdomainsEnabled) return false;
  const host = APP_HOST.split(':')[0];
  return !(host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host));
}

/** Working public link for a school: production me `sub.domain`, warna `?school=`. */
export function schoolUrl(subdomain: string): string {
  if (!supportsSubdomains()) {
    return `${APP_ORIGIN}/?school=${encodeURIComponent(subdomain)}`;
  }
  return `${APP_ORIGIN.replace('://', `://${subdomain}.`)}/`;
}

/** Short label shown next to the active school. */
export function schoolLabel(subdomain: string): string {
  if (!supportsSubdomains()) {
    return `${APP_HOST}/?school=${subdomain}`;
  }
  return `${subdomain}.${APP_HOST}`;
}
