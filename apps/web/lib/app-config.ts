/**
 * App-level URL config. Ek hi jagah se poora branding/domain control hota hai,
 * taaki domain badalne par UI me kahin purana naam na reh jaye.
 */

const configured = process.env.NEXT_PUBLIC_APP_ORIGIN?.trim() ?? '';

export const APP_ORIGIN = (configured || 'https://school.nasven.com').replace(/\/+$/, '');

/** Host only, e.g. `school.nasven.com` — UI labels ke liye. */
export const APP_HOST = APP_ORIGIN.replace(/^https?:\/\//, '');

/** Working public link for a school (subdomain routing se pehle query param). */
export function schoolUrl(subdomain: string): string {
  return `${APP_ORIGIN}/?school=${encodeURIComponent(subdomain)}`;
}

/** Short label shown next to the active school, e.g. `school.nasven.com/?school=sunrise`. */
export function schoolLabel(subdomain: string): string {
  return `${APP_HOST}/?school=${subdomain}`;
}
