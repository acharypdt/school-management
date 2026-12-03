import { createApp } from './app';
import type { Env } from './env';

type App = ReturnType<typeof createApp>;

let cached: { env: Env; app: App } | null = null;

function getApp(env: Env): App {
  if (!cached || cached.env !== env) {
    cached = { env, app: createApp(env) };
  }
  return cached.app;
}

export default {
  fetch(request: Request, env: Env, executionCtx: ExecutionContext): Response | Promise<Response> {
    return getApp(env).fetch(request, env, executionCtx);
  },
};
