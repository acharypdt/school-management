import { fail } from './respond';

/**
 * TEMPORARY. Authentication lands in the next change; until then the admin
 * endpoints must not be reachable in production.
 *
 * They refuse unless ALLOW_INSECURE_ADMIN=true is set explicitly, which the
 * README tells you to do only in .env.local. A flag that must be turned ON is
 * much safer than a flag that must be remembered to turn OFF.
 */
export function requireAdmin(): Response | null {
  if (process.env.ALLOW_INSECURE_ADMIN === 'true') return null;
  return fail(
    'Admin API is not available until authentication is implemented',
    503
  );
}
