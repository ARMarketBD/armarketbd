import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('application environment configuration', () => {
  it('uses the documented APP_* names as the canonical settings', async () => {
    vi.stubEnv('APP_ENV', 'local');
    vi.stubEnv('APP_NAME', 'Armarket');
    vi.stubEnv('APP_PORT', '4321');
    vi.stubEnv('APP_URL', 'https://api.example.test');
    vi.stubEnv('WEB_URL', 'https://shop.example.test');
    vi.stubEnv('APP_LOCALE', 'en');

    const config = await import('../../config/app');

    expect(config.APP_ENV).toBe('local');
    expect(config.NODE_ENV).toBe('development');
    expect(config.PLATFORM_NAME).toBe('Armarket');
    expect(config.PORT).toBe(4321);
    expect(config.APP_URL).toBe('https://api.example.test');
    expect(config.FRONTEND_URL).toBe('https://shop.example.test');
    expect(config.APP_LOCALE).toBe('en');
  });

  it('derives independent access and refresh signing keys from one JWT_SECRET', async () => {
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('JWT_SECRET', 'a'.repeat(64));
    vi.stubEnv('JWT_ACCESS_SECRET', '');
    vi.stubEnv('JWT_REFRESH_SECRET', '');

    const config = await import('../../config/app');

    expect(config.NODE_ENV).toBe('production');
    expect(config.JWT_ACCESS_SECRET).not.toBe(config.JWT_REFRESH_SECRET);
    expect(config.JWT_ACCESS_SECRET).toHaveLength(64);
    expect(config.JWT_REFRESH_SECRET).toHaveLength(64);
  });

  it('rejects a weak JWT_SECRET in production', async () => {
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('JWT_SECRET', 'jwt-secret');
    vi.stubEnv('JWT_ACCESS_SECRET', '');
    vi.stubEnv('JWT_REFRESH_SECRET', '');

    await expect(import('../../config/app')).rejects.toThrow(
      /JWT_SECRET must be configured with at least 32 characters/
    );
  });
});
