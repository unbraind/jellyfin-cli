const nativeFetch = process.versions.bun ? Bun.fetch : globalThis.fetch;

/**
 * Routes official OpenAPI requests to a second loopback stub, preserving request headers.
 * @param serverOrigin - Configured Jellyfin stub origin.
 * @param fallbackOrigin - Official OpenAPI stub origin.
 * @returns A fetch implementation restricted to the test servers.
 */
export function openApiLoopbackFetch(serverOrigin: string, fallbackOrigin: string): typeof fetch {
  return Object.assign(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin === 'https://repo.jellyfin.org' && url.pathname.startsWith('/files/openapi/stable/')) {
      const target = new URL(url.pathname + url.search, fallbackOrigin);
      return nativeFetch(input instanceof Request ? new Request(target, input) : target, init);
    }
    if (url.origin !== serverOrigin) throw new Error('Unexpected request outside the Jellyfin stub');
    return nativeFetch(input, init);
  }, { preconnect: nativeFetch.preconnect });
}

const { JF_TEST_SERVER_ORIGIN, JF_TEST_FALLBACK_ORIGIN } = process.env;
if (JF_TEST_SERVER_ORIGIN && JF_TEST_FALLBACK_ORIGIN) {
  globalThis.fetch = openApiLoopbackFetch(JF_TEST_SERVER_ORIGIN, JF_TEST_FALLBACK_ORIGIN);
}
