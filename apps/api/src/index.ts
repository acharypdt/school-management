import { createApp } from './app';
import { assertEnv, type Env } from './env';

type App = ReturnType<typeof createApp>;

let cached: { env: Env; app: App } | null = null;

function getApp(env: Env): App {
  if (!cached || cached.env !== env) {
    // Fail fast in production on misconfiguration instead of serving a
    // degraded app against an invalid database URL.
    if ((env as Env & { NODE_ENV?: string }).NODE_ENV === 'production') {
      assertEnv(env);
    }
    cached = { env, app: createApp(env) };
  }
  return cached.app;
}

export default {
  fetch(
    request: Request,
    env: Env,
    executionCtx?: { waitUntil(promise: Promise<unknown>): void; passThroughOnException(): void }
  ): Response | Promise<Response> {
    return getApp(env).fetch(request, env, executionCtx);
  },
};
