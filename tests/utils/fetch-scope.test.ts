import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLoopbackFetch } from './fetch-scope.js';

describe('loopback fetch with an existing global mock', () => {
  const mockFetch = vi.fn<typeof fetch>();
  let previousFetch: typeof fetch;

  beforeEach(() => {
    previousFetch = globalThis.fetch;
    globalThis.fetch = mockFetch;
  });

  afterEach(() => {
    const restoredFetch = globalThis.fetch;
    globalThis.fetch = previousFetch;
    expect(restoredFetch).toBe(mockFetch);
  });

  describe('using native transport', () => {
    useLoopbackFetch();

    it('reaches the stub and leaves the existing mock untouched', async () => {
      const server = Bun.serve({
        hostname: '127.0.0.1',
        port: 0,
        fetch: () => new Response('loopback response'),
      });
      try {
        const response = await fetch(`http://127.0.0.1:${server.port}/`);
        expect(await response.text()).toBe('loopback response');
        expect(mockFetch).not.toHaveBeenCalled();
      } finally {
        server.stop(true);
      }
    });
  });
});
