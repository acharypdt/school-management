import { json } from '@/lib/api/respond';
import { readSessionCookie, verifySessionToken } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await verifySessionToken(readSessionCookie(request));
  if (!session) {
    return json({ signedIn: false }, 401);
  }
  return json({ signedIn: true, role: session.role });
}
