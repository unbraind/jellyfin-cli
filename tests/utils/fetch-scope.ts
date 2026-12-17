import { afterEach, beforeEach } from 'vitest';

const nativeFetch = process.versions.bun ? Bun.fetch : globalThis.fetch;

/**
 * Installs a fetch implementation for each test in the current suite.
 * @param replacement - The fetch implementation to use during the test.
 */
export function useTestFetch(replacement: typeof fetch): void {
  let previousFetch: typeof fetch;

  beforeEach(() => {
    previousFetch = globalThis.fetch;
    globalThis.fetch = replacement;
  });

  afterEach(() => {
    globalThis.fetch = previousFetch;
  });
}

/** Uses the runtime's HTTP transport for tests that call a loopback server in process. */
export function useLoopbackFetch(): void {
  useTestFetch(nativeFetch);
}
