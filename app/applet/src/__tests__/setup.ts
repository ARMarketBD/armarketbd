import '@testing-library/jest-dom';
import { beforeAll, afterAll, vi } from 'vitest';

// Global mocks if needed
beforeAll(() => {
  // Setup global fetch to handle relative URLs
  global.fetch = vi.fn((url: any, options?: any) => {
    if (typeof url === 'string' && url.startsWith('/')) {
        url = 'http://localhost:3000' + url;
    }
    return fetch(url, options);
  });
});

afterAll(() => {
  vi.clearAllMocks();
});
