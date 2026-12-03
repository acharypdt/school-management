import { json } from '@/lib/api/respond';
import { buildClearSessionCookie } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function POST() {
  const response = json({ ok: true });
  response.headers.append('set-cookie', buildClearSessionCookie());
  return response;
}
