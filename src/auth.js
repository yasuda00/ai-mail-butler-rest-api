import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthEndpoint, createAuthMiddleware } from 'better-auth/api';
import { deleteSessionCookie } from 'better-auth/cookies';

export const revokeSessionPath = '/mail-butler-sign-out';
const revokeSession = createAuthEndpoint(revokeSessionPath, { method: 'POST', requireHeaders: true }, async (ctx) => {
  const token = await ctx.getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret);
  if (token) {
    try {
      await ctx.context.internalAdapter.deleteSession(token);
    } catch {
      throw new APIError('SERVICE_UNAVAILABLE', { message: 'Unable to end session' });
    }
  }
  deleteSessionCookie(ctx);
  return ctx.json({ success: true });
});

// Google is the only provider; account updates can omit providerId.
const discardGoogleTokens = async () => ({
  data: { accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null },
});

function required(env, key) {
  const value = env[key]?.trim();
  if (!value) throw new Error(`${key} is required`);
  return value;
}

export function createAuth({ prisma, env, database = prismaAdapter(prisma, { provider: 'postgresql' }) }) {
  const baseURL = new URL(required(env, 'BETTER_AUTH_URL'));
  const localHttp = baseURL.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(baseURL.hostname);
  if ((!localHttp && baseURL.protocol !== 'https:') || baseURL.href !== `${baseURL.origin}/` ||
      (env.NODE_ENV === 'production' && baseURL.protocol !== 'https:')) {
    throw new Error('BETTER_AUTH_URL must be a public HTTPS origin (HTTP is allowed for local development only)');
  }
  const secret = required(env, 'BETTER_AUTH_SECRET');
  if (secret.length < 32) throw new Error('BETTER_AUTH_SECRET must be at least 32 characters');
  const webClientId = required(env, 'GOOGLE_CLIENT_ID');

  return betterAuth({
    baseURL: baseURL.origin,
    secret,
    database,
    telemetry: { enabled: false },
    logger: { log(level) {
      if (level === 'error') console.error('Authentication request failed');
    } },
    emailAndPassword: { enabled: false },
    account: { encryptOAuthTokens: true, accountLinking: { enabled: false }, storeAccountCookie: false },
    databaseHooks: {
      account: {
        create: { before: discardGoogleTokens },
        update: { before: discardGoogleTokens },
      },
    },
    socialProviders: {
      google: {
        clientId: webClientId,
        clientSecret: required(env, 'GOOGLE_CLIENT_SECRET'),
        includeGrantedScopes: false,
        disableIdTokenSignIn: true,
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-in/social') return;
        const { scopes, additionalParams, idToken } = ctx.body;
        if (scopes?.length || Object.keys(additionalParams ?? {}).length) {
          throw new APIError('BAD_REQUEST', { message: 'Only Google identity scopes are supported' });
        }
        if (idToken) throw new APIError('BAD_REQUEST', { message: 'Use Google browser redirect sign-in' });
      }),
    },
    disabledPaths: ['/sign-out'],
    plugins: [{ id: 'mail-butler-session', endpoints: { revokeSession } }],
  });
}
