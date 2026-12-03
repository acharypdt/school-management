import { MissingTenantError } from '../db/with-tenant';
import { TenantNotFoundError } from '../tenant';

export function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store' },
  });
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>): Response {
  return json({ error: message, ...extra }, status);
}

/** Maps the errors we raise on purpose onto status codes; anything else becomes a 500. */
export function toErrorResponse(error: unknown): Response {
  if (error instanceof TenantNotFoundError) {
    return fail('Unknown school', 404);
  }
  if (error instanceof MissingTenantError) {
    return fail('Missing tenant context', 500);
  }
  if (error instanceof ValidationError) {
    return fail(error.message, 422, { field: error.field });
  }
  console.error('[api] unhandled error', error);
  return fail('Something went wrong', 500);
}

export class ValidationError extends Error {
  field?: string;
  constructor(message: string, field?: string) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}
