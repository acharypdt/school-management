import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    public readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500 | 503,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function jsonError(c: Context, status: number, code: string, message: string) {
  return c.json({ error: { code, message } }, status as 400);
}

export function handleError(c: Context, error: unknown) {
  if (error instanceof AppError) {
    return jsonError(c, error.status, error.code, error.message);
  }

  if (error instanceof ZodError) {
    const message = error.issues[0]?.message ?? 'अमान्य इनपुट।';
    return jsonError(c, 400, 'VALIDATION_ERROR', message);
  }

  if (error instanceof HTTPException) {
    return jsonError(c, error.status, 'HTTP_ERROR', error.message);
  }

  console.error('Unhandled API error', error);
  return jsonError(c, 500, 'INTERNAL_ERROR', 'सर्वर में तकनीकी त्रुटि हुई। कृपया पुनः प्रयास करें।');
}
