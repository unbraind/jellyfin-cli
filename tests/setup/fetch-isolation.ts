import { afterAll, afterEach, expect } from 'vitest';

const originalFetch = globalThis.fetch;

/** Checks the fetch identity after test and suite cleanup. */
function assertFetchRestored(): void {
  expect(globalThis.fetch, 'A test left globalThis.fetch replaced').toBe(originalFetch);
}

afterEach(assertFetchRestored);
afterAll(assertFetchRestored);
