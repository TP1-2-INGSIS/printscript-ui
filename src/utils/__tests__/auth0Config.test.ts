import { describe, expect, it } from 'vitest';
import { buildAuth0Config, DEFAULT_AUTH0_SCOPE, resolveAuth0Scope } from '../auth0Config';

describe('resolveAuth0Scope', () => {
  it('defaults to the OIDC scopes plus the snippet API scopes', () => {
    expect(DEFAULT_AUTH0_SCOPE).toBe('openid profile email read:snippets write:snippets');
    expect(resolveAuth0Scope(undefined)).toBe(DEFAULT_AUTH0_SCOPE);
    expect(resolveAuth0Scope(null)).toBe(DEFAULT_AUTH0_SCOPE);
    expect(resolveAuth0Scope('')).toBe(DEFAULT_AUTH0_SCOPE);
    expect(resolveAuth0Scope('   ')).toBe(DEFAULT_AUTH0_SCOPE);
  });

  it('keeps openid profile email when a custom scope is configured', () => {
    expect(resolveAuth0Scope('read:snippets')).toBe('openid profile email read:snippets');
  });

  it('normalizes whitespace and removes duplicates so the token cache key is stable', () => {
    expect(resolveAuth0Scope('  email   read:snippets\twrite:snippets read:snippets openid ')).toBe(
      'openid profile email read:snippets write:snippets',
    );
  });
});

describe('buildAuth0Config', () => {
  const env = {
    VITE_AUTH0_DOMAIN: 'tenant.example.com',
    VITE_AUTH0_CLIENT_ID: 'client-id',
    VITE_AUTH0_AUDIENCE: 'https://api.example.com/',
  };

  it('requests the audience and the default scopes, redirecting back to the page origin', () => {
    expect(buildAuth0Config(env, 'https://app.example.com')).toEqual({
      domain: 'tenant.example.com',
      clientId: 'client-id',
      cacheLocation: 'memory',
      authorizationParams: {
        redirect_uri: 'https://app.example.com',
        audience: 'https://api.example.com/',
        scope: 'openid profile email read:snippets write:snippets',
      },
    });
  });

  it('uses VITE_AUTH0_SCOPE and the localStorage cache when configured', () => {
    const config = buildAuth0Config(
      { ...env, VITE_AUTH0_SCOPE: 'read:snippets', VITE_AUTH0_CACHE_LOCATION: 'localstorage' },
      'http://localhost:5173',
    );
    expect(config.cacheLocation).toBe('localstorage');
    expect(config.authorizationParams?.scope).toBe('openid profile email read:snippets');
  });

  it('falls back to empty domain and client id and the memory cache', () => {
    const config = buildAuth0Config({ VITE_AUTH0_CACHE_LOCATION: 'session' }, 'http://x');
    expect(config.domain).toBe('');
    expect(config.clientId).toBe('');
    expect(config.cacheLocation).toBe('memory');
    expect(config.authorizationParams?.audience).toBeUndefined();
  });
});
