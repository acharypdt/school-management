import { requireTenant } from '@/lib/tenant';
import { fail, json, toErrorResponse } from '@/lib/api/respond';
import { withTenant } from '@/lib/db/with-tenant';
import { dummyVerify, verifyPassword } from '@/lib/auth/password';
import { buildSessionCookie, createSessionToken } from '@/lib/auth/session';
import type { UserRow } from '@/lib/db/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const tenant = await requireTenant(request);
    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      password?: string;
    };

    const email = (body.email ?? '').trim().toLowerCase();
    const password = body.password ?? '';
    if (!email || !password) {
      return fail('Email and password are required', 422);
    }

    const user = await withTenant(tenant.id, async (client) => {
      const { rows } = await client.query<UserRow>(
        'SELECT * FROM users WHERE lower(email) = $1 AND is_active = true',
        [email]
      );
      return rows[0] ?? null;
    });

    if (!user) {
      // Spend the same time as a real check so the response time does not
      // reveal which email addresses have accounts.
      await dummyVerify();
      return fail('Email or password is incorrect', 401);
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      return fail('Email or password is incorrect', 401);
    }

    const token = await createSessionToken({
      sub: user.id,
      tid: tenant.id,
      role: user.role,
    });

    const response = json({
      email: user.email,
      role: user.role,
      school: tenant.slug,
    });
    response.headers.append('set-cookie', buildSessionCookie(token));
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
