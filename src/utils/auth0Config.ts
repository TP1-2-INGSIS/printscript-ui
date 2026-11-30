import type { Auth0ProviderOptions } from '@auth0/auth0-react';

/** OIDC scopes the UI always needs: the navbar shows the user's name, email and picture. */
export const BASE_AUTH0_SCOPES = ['openid', 'profile', 'email'] as const;

/** API scopes snippet-service checks (read and write snippets, rules and tests). */
export const DEFAULT_API_SCOPES = ['read:snippets', 'write:snippets'] as const;

export const DEFAULT_AUTH0_SCOPE = [...BASE_AUTH0_SCOPES, ...DEFAULT_API_SCOPES].join(' ');

/**
 * Scope requested to Auth0. A blank value falls back to DEFAULT_AUTH0_SCOPE; a custom value is
 * kept, but always together with openid/profile/email. The result is deduplicated and normalized
 * so it is one stable string: the Auth0 SDK caches tokens per audience + scope, and every
 * getAccessTokenSilently() call (no arguments) reuses this same value from the provider.
 */
export const resolveAuth0Scope = (raw?: string | null): string => {
  const custom = (raw ?? '').trim();
  if (!custom) return DEFAULT_AUTH0_SCOPE;
  return Array.from(new Set([...BASE_AUTH0_SCOPES, ...custom.split(/\s+/)])).join(' ');
};

export type Auth0Env = {
  VITE_AUTH0_DOMAIN?: string;
  VITE_AUTH0_CLIENT_ID?: string;
  VITE_AUTH0_AUDIENCE?: string;
  VITE_AUTH0_SCOPE?: string;
  VITE_AUTH0_CACHE_LOCATION?: string;
};

export type Auth0Config = Pick<
  Auth0ProviderOptions,
  'domain' | 'clientId' | 'cacheLocation' | 'authorizationParams'
>;

/** Auth0Provider options built from the (build time) Vite env and the page origin. */
export const buildAuth0Config = (env: Auth0Env, origin: string): Auth0Config => ({
  domain: env.VITE_AUTH0_DOMAIN ?? '',
  clientId: env.VITE_AUTH0_CLIENT_ID ?? '',
  cacheLocation: env.VITE_AUTH0_CACHE_LOCATION === 'localstorage' ? 'localstorage' : 'memory',
  authorizationParams: {
    redirect_uri: origin,
    audience: env.VITE_AUTH0_AUDIENCE,
    scope: resolveAuth0Scope(env.VITE_AUTH0_SCOPE),
  },
});
