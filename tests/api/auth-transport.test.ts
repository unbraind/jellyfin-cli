import { createServer, type Server } from 'node:http';
import { afterEach, beforeEach, expect, it } from 'vitest';
import packageJson from '../../package.json' with { type: 'json' };
import { JellyfinApiClient } from '../../src/api/client.js';
import { ImagesApi } from '../../src/api/images.js';
import { LibraryApi } from '../../src/api/library.js';
import { SystemApi } from '../../src/api/system.js';
import type { JellyfinConfig } from '../../src/types/index.js';
import { fetchOpenApiDocument } from '../../src/utils/openapi-source.js';

const identity = `MediaBrowser Client="jellyfin-cli", Device="CLI", DeviceId="jellyfin-cli", Version="${packageJson.version}"`;
const key = 'key+",=%';
const session = 'session+",=%';
const expectedKey = identity + ', Token="key%2B%22%2C%3D%25"';
const expectedSession = identity + ', Token="session%2B%22%2C%3D%25"';
const loginPath = '/Users/AuthenticateByName';
const requests: {
  method: string | undefined;
  path: string | undefined;
  authorization: string | undefined;
  legacy: string | undefined;
  contentType: string | undefined;
  body: string;
}[] = [];
let server: Server;
let serverUrl: string;
let previousFetch: typeof fetch;

beforeEach(async () => {
  previousFetch = globalThis.fetch;
  // Bun runs other API files in this process, and some replace the global fetch.
  if (process.versions.bun) globalThis.fetch = Bun.fetch;
  requests.length = 0;
  server = createServer(async (request, response) => {
    request.setEncoding('utf8');
    let body = '';
    for await (const chunk of request) body += chunk;
    const authorization = request.headers.authorization;
    const legacy = request.headers['x-emby-token']?.toString();
    requests.push({
      method: request.method, path: request.url, authorization, legacy,
      contentType: request.headers['content-type'], body,
    });
    response.setHeader('content-type', 'application/json');
    if (request.url === loginPath && authorization === identity && legacy === undefined) {
      response.end(JSON.stringify({ User: { Id: 'stub-user' }, AccessToken: session }));
    } else if (legacy !== undefined || (authorization !== expectedKey && authorization !== expectedSession)) {
      response.writeHead(401).end('{}');
    } else if (request.method === 'POST') {
      response.writeHead(204).end();
    } else if (request.url === '/api-docs/openapi.json') {
      response.end(JSON.stringify({ info: { version: '12.4.0' }, paths: {} }));
    } else {
      response.end('{}');
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Loopback stub did not bind to a TCP port');
  serverUrl = 'http://127.0.0.1:' + address.port;
});

afterEach(async () => {
  globalThis.fetch = previousFetch;
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const operations: {
  path: string;
  method: string;
  run: (config: JellyfinConfig) => Promise<unknown>;
}[] = [
  { path: '/System/Info', method: 'GET', run: (config) => new JellyfinApiClient(config).getSystemInfo() },
  { path: '/System/Logs/Log?name=stub%20log', method: 'GET',
    run: (config) => new SystemApi(config).getSystemLogFile('stub log') },
  { path: '/Items/stub-item/Download', method: 'GET', run: (config) => new LibraryApi(config).getItemDownload('stub-item') },
  { path: '/Items/stub-item/Images', method: 'POST',
    run: (config) => new ImagesApi(config).uploadItemImage('stub-item', 'Primary', new Blob(['stub-image'])) },
  { path: '/Users/stub-user/Images/Primary', method: 'POST',
    run: (config) => new ImagesApi(config).uploadUserImage('stub-user', 'Primary', new Blob(['stub-image'])) },
  { path: '/api-docs/openapi.json', method: 'GET',
    run: (config) => fetchOpenApiDocument(config, { officialFallback: false }) },
];

it.each(operations)('authenticates $method $path with an API key', async ({ method, path, run }) => {
  await run({ serverUrl, apiKey: key });
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ method, path, authorization: expectedKey, legacy: undefined });
  if (method === 'POST') {
    expect(requests[0]?.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(requests[0]?.body).toContain('stub-image');
  }
});

it('uses metadata alone for password login and the issued token on the next request', async () => {
  const client = new JellyfinApiClient({ serverUrl });
  await client.authenticate('stub-user', 'stub-password');
  await client.getSystemInfo();
  expect(requests).toEqual([
    {
      method: 'POST', path: loginPath, authorization: identity, legacy: undefined,
      contentType: 'application/json', body: JSON.stringify({ Username: 'stub-user', Pw: 'stub-password' }),
    },
    {
      method: 'GET', path: '/System/Info', authorization: expectedSession, legacy: undefined,
      contentType: 'application/json', body: '',
    },
  ]);
});

it.each(operations)('authenticates $method $path with an issued session token', async ({ method, path, run }) => {
  const client = new JellyfinApiClient({ serverUrl });
  await client.authenticate('stub-user', 'stub-password');
  await run({ serverUrl, apiKey: client.getAccessToken() });
  expect(requests).toHaveLength(2);
  expect(requests[1]).toMatchObject({ method, path, authorization: expectedSession, legacy: undefined });
});

it('logs in once after an anonymous schema request is challenged', async () => {
  const result = await fetchOpenApiDocument({
    serverUrl, username: 'stub-user', password: 'stub-password',
  }, { officialFallback: false });
  expect(result.sourceKind).toBe('server');
  expect(requests.map(({ method, path, authorization, legacy }) => [method, path, authorization, legacy])).toEqual([
    ['GET', '/api-docs/openapi.json', undefined, undefined],
    ['POST', loginPath, identity, undefined],
    ['GET', '/api-docs/openapi.json', expectedSession, undefined],
  ]);
});
