import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const ENV_FILE = fileURLToPath(new URL('../.env', import.meta.url));

const optionalText = z.string().trim().optional();

const originUrl = z
  .url({ protocol: /^https?$/ })
  .transform((value) => value.replace(/\/+$/, ''));

const positiveInt = (fallback) => z.coerce.number().int().positive().default(fallback);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(0).default(3000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).optional(),

    DATABASE_URL: optionalText,

    ADMIN_USERNAME: z.string().trim().min(1).default('admin'),
    ADMIN_PASSWORD: optionalText,
    ADMIN_SESSION_HOURS: positiveInt(12),

    FRONTEND_URL: originUrl.optional(),
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((value) => value.split(',').map((item) => item.trim()).filter(Boolean))
      .pipe(z.array(originUrl)),

    VERIFY_TOKEN: optionalText,
    PAGE_ACCESS_TOKEN: optionalText,
    APP_SECRET: optionalText,
    GRAPH_API_VERSION: z.string().regex(/^v\d+\.\d+$/).default('v25.0'),
    GRAPH_API_BASE: originUrl.default('https://graph.facebook.com'),

    NOMINATIM_URL: originUrl.default('https://nominatim.openstreetmap.org'),
    NOMINATIM_USER_AGENT: z
      .string()
      .default('buspulse/1.0'),
    NOMINATIM_INTERVAL_MS: positiveInt(1100),

    ROUTING_URL: originUrl.default('https://router.project-osrm.org'),

    ONLINE_SECONDS: positiveInt(120),
    OFFLINE_SECONDS: positiveInt(600),
    POSITION_RETENTION_DAYS: positiveInt(7),
    TIMEZONE: z.string().default('Asia/Dhaka'),
  })
  .superRefine((env, ctx) => {
    const fail = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (env.OFFLINE_SECONDS <= env.ONLINE_SECONDS) {
      fail('OFFLINE_SECONDS', 'must be greater than ONLINE_SECONDS');
    }
    if (env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length < 12) {
      fail('ADMIN_PASSWORD', 'must be at least 12 characters');
    }
    if (env.NODE_ENV !== 'production') return;
    if (!env.DATABASE_URL) fail('DATABASE_URL', 'is required in production');
    if (!env.ADMIN_PASSWORD) fail('ADMIN_PASSWORD', 'is required in production');
    if (env.PAGE_ACCESS_TOKEN && !env.APP_SECRET) {
      fail('APP_SECRET', 'is required when PAGE_ACCESS_TOKEN is set, to verify Messenger requests');
    }
  });

export function loadConfig(source = process.env) {
  // A blank line in .env or an empty field in a dashboard means "not set".
  const provided = Object.fromEntries(Object.entries(source).filter(([, value]) => value?.trim()));
  const result = schema.safeParse(provided);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  const env = result.data;
  const isProduction = env.NODE_ENV === 'production';
  const origins = new Set(env.CORS_ORIGINS);
  if (env.FRONTEND_URL) origins.add(env.FRONTEND_URL);
  if (!isProduction) origins.add('http://localhost:5173');
  return {
    ...env,
    isProduction,
    corsOrigins: [...origins],
    trustProxy: env.TRUST_PROXY ?? (isProduction ? 1 : 0),
  };
}

export function loadConfigFromEnvironment() {
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
  return loadConfig();
}
