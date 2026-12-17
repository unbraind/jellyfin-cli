import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decode } from '@toon-format/toon';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { JellyfinApiClient } from '../../src/api/client.js';
import { LibraryApi } from '../../src/api/library.js';
import { runCliInProcess } from '../utils/run-cli-in-process.js';

type RecordedRequest = {
  method: string;
  path: string;
  query: Record<string, string>;
  contentType: string | null;
  body: unknown;
};

const itemId = '11111111-1111-1111-1111-111111111111';
const userId = '22222222-2222-2222-2222-222222222222';
const configuredUser = '33333333-3333-3333-3333-333333333333';
const requests: RecordedRequest[] = [];
const requiredBodies = new Set([
  '/Sessions/synthetic-session/Message', '/Library/VirtualFolders/Paths',
  '/SyncPlay/New', '/SyncPlay/NextItem', '/SyncPlay/PreviousItem', '/SyncPlay/SetNewQueue',
  '/SyncPlay/Buffering', '/SyncPlay/Ready',
]);
let server: Server;
let serverUrl: string;
let configDir: string;
let rejectTrailers: boolean;

/**
 * Supplies the minimal synthetic response for the read endpoints.
 * @param path - The exact request pathname.
 * @returns A synthetic response compatible with the endpoint's formatter.
 */
function getReadResponse(path: string) {
  if (path === '/Reports/Headers') return [{ Name: 'Name', FieldName: 'Name' }];
  if (path === '/LiveTv/Tuners/Discover') return [];
  return { Id: itemId, Name: 'Synthetic item', Items: [] };
}

beforeEach(async () => {
  requests.length = 0;
  rejectTrailers = false;
  configDir = mkdtempSync(join(tmpdir(), 'jf-command-contracts-'));
  server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', serverUrl);
    request.setEncoding('utf8');
    let text = '';
    for await (const chunk of request) text += chunk;
    requests.push({
      method: request.method ?? '',
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      contentType: request.headers['content-type'] ?? null,
      body: text ? JSON.parse(text) as unknown : null,
    });

    if (requiredBodies.has(url.pathname) && !text) {
      response.writeHead(400).end('Missing JSON body');
    } else if (request.method === 'POST') {
      response.writeHead(204).end();
    } else if (url.pathname === '/Trailers' && rejectTrailers) {
      response.writeHead(404).end();
    } else {
      const payload = url.pathname.endsWith('/System/Info/Public')
        ? { ServerName: url.pathname.startsWith('/named/') ? 'Named server' : 'Default server' }
        : getReadResponse(url.pathname);
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(payload));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Loopback stub did not bind to a TCP port');
  serverUrl = 'http://127.0.0.1:' + address.port;
});

afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  rmSync(configDir, { recursive: true, force: true });
});

/**
 * Runs the production CLI against the current loopback server and a fresh profile.
 * @param args - CLI arguments.
 * @param useProfiles - Whether to resolve the URL from synthetic on-disk profiles.
 * @returns The exit status and captured output streams.
 */
function runCli(args: string[], useProfiles = false) {
  return runCliInProcess(['--explain', ...args], {
    HOME: configDir,
    XDG_CONFIG_HOME: configDir,
    JELLYFIN_CONFIG_DIR: configDir,
    JELLYFIN_SERVER_URL: useProfiles ? undefined : serverUrl,
    JF_SERVER_URL: undefined,
    JELLYFIN_API_KEY: 'synthetic-key',
    JELLYFIN_USER_ID: configuredUser,
    JELLYFIN_READ_ONLY: '',
    JELLYFIN_EXPLAIN: '',
  });
}

it.each([
  { format: 'json', timeout: ['--timeout', '5000'], body: { Header: 'Greeting', Text: 'Hello', TimeoutMs: 5000 } },
  { format: 'toon', timeout: [], body: { Header: 'Greeting', Text: 'Hello' } },
])('sends a MessageCommand JSON body with $format output', async ({ format, timeout, body }) => {
  const path = '/Sessions/synthetic-session/Message';
  const result = await runCli(['-f', format, 'sessions', 'message', 'synthetic-session',
    '--header', 'Greeting', '--text', 'Hello', ...timeout]);
  expect(requests).toEqual([{ method: 'POST', path, query: {}, contentType: 'application/json', body }]);
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stderr)).toMatchObject({
    type: 'request_explain',
    data: { method: 'POST', path, body, read_only_safe: false },
  });
  expect(JSON.parse(result.stderr).data.query).toBeUndefined();
  const output = { message: 'Message sent', success: true };
  expect(format === 'json' ? JSON.parse(result.stdout) : decode(result.stdout))
    .toEqual(format === 'json' ? output : { type: 'message', data: output });
});

it('keeps the active media path request on the client with the required body', async () => {
  const path = '/Library/VirtualFolders/Paths';
  const body = { Name: 'Movies', PathInfo: { Path: '/media/movies' } };
  const result = await runCli(['-f', 'json', 'library', 'add-path', 'Movies', '/media/movies', '--refresh']);
  expect(requests).toEqual([{ method: 'POST', path, query: { refreshLibrary: 'true' }, contentType: 'application/json', body }]);
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stderr)).toMatchObject({
    type: 'request_explain',
    data: { method: 'POST', path, query: { refreshLibrary: true }, body, read_only_safe: false },
  });
  expect(JSON.parse(result.stdout)).toEqual({ message: "Path '/media/movies' added to 'Movies'", success: true });
  expect(Object.hasOwn(LibraryApi.prototype, 'addMediaPath')).toBe(false);
});

it.each([
  { args: ['create'], endpoint: 'New', body: {} },
  { args: ['new'], endpoint: 'New', body: {} },
  { args: ['next'], endpoint: 'NextItem', body: {} },
  { args: ['previous'], endpoint: 'PreviousItem', body: {} },
  { args: ['set-queue', itemId, '--start-ticks', '50'], endpoint: 'SetNewQueue',
    body: { PlayingQueue: [itemId], StartPositionTicks: 50 } },
])('sends the required SyncPlay JSON for $args', async ({ args, endpoint, body }) => {
  const path = '/SyncPlay/' + endpoint;
  const result = await runCli(['-f', 'json', 'syncplay', ...args]);
  expect(requests).toEqual([{ method: 'POST', path, query: {}, contentType: 'application/json', body }]);
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stderr)).toMatchObject({
    type: 'request_explain',
    data: { method: 'POST', path, body, read_only_safe: false },
  });
  expect(JSON.parse(result.stdout)).toMatchObject({ success: true });
});

it.each([
  { args: ['livetv', 'recommended'], path: '/LiveTv/Programs/Recommended', query: { limit: '20' } },
  { args: ['livetv', 'recording-folders'], path: '/LiveTv/Recordings/Folders', query: {} },
  { args: ['livetv', 'recording', itemId], path: '/LiveTv/Recordings/' + itemId, query: {} },
  { args: ['discover', 'album-mix', itemId], path: '/Albums/' + itemId + '/InstantMix', query: { limit: '50' } },
  { args: ['discover', 'song-mix', itemId], path: '/Songs/' + itemId + '/InstantMix', query: { limit: '50' } },
  { args: ['discover', 'trailers'], path: '/Trailers', query: { limit: '20', startIndex: '0' } },
])('sends the explicit user filter for $args', async ({ args, path, query }) => {
  const result = await runCli(['-f', 'toon', ...args, '--user-id', userId]);
  expect(requests).toEqual([{ method: 'GET', path, query: { ...query, userId }, contentType: 'application/json', body: null }]);
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stderr)).toMatchObject({
    type: 'request_explain',
    data: { method: 'GET', path, query: { userId }, read_only_safe: true },
  });
  expect(decode(result.stdout)).toMatchObject({ type: args[1] === 'recording' ? 'item' : 'items' });
});

it('preserves the user filter on the trailers fallback', async () => {
  rejectTrailers = true;
  const result = await runCli(['-f', 'json', 'discover', 'trailers', '--user-id', userId]);
  expect(requests).toEqual([
    { method: 'GET', path: '/Trailers', query: { userId, limit: '20', startIndex: '0' }, contentType: 'application/json', body: null },
    { method: 'GET', path: '/Items', query: {
      userId, includeItemTypes: 'Trailer', recursive: 'true', limit: '20', startIndex: '0',
    }, contentType: 'application/json', body: null },
  ]);
  expect(result.code).toBe(0);
  const explained = result.stderr.trim().split('\n').map((line) => JSON.parse(line) as unknown);
  expect(explained).toEqual(['/Trailers', '/Items'].map((path) => expect.objectContaining({
    type: 'request_explain',
    data: expect.objectContaining({ method: 'GET', path, query: expect.objectContaining({ userId }) }),
  })));
  expect(JSON.parse(result.stdout)).toEqual([]);
});

it('passes newDevicesOnly to tuner discovery', async () => {
  const path = '/LiveTv/Tuners/Discover';
  const result = await runCli(['-f', 'json', 'livetv', 'discover-tuners', '--new-devices-only']);
  expect(requests).toEqual([{ method: 'GET', path, query: { newDevicesOnly: 'true' }, contentType: 'application/json', body: null }]);
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stderr)).toMatchObject({
    type: 'request_explain',
    data: { method: 'GET', path, query: { newDevicesOnly: true }, read_only_safe: true },
  });
  expect(JSON.parse(result.stdout)).toEqual([]);
});

it.each([{ args: ['--server', 'named', 'config', 'test'] }, { args: ['config', 'test', '--name', 'named'] }])(
  'tests the named config profile with $args',
  async ({ args }) => {
    writeFileSync(join(configDir, 'settings.json'), JSON.stringify({
      defaultServer: { serverUrl },
      servers: { named: { serverUrl: serverUrl + '/named' } },
    }));
    const result = await runCli(['-f', 'json', ...args], true);
    expect(requests).toEqual([{
      method: 'GET', path: '/named/System/Info/Public', query: {}, contentType: 'application/json', body: null,
    }]);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stderr)).toMatchObject({
      type: 'request_explain',
      data: { method: 'GET', path: '/System/Info/Public', read_only_safe: true },
    });
    expect(JSON.parse(result.stdout)).toMatchObject({ name: 'Named server' });
  },
);

it('requests report headers using the plugin controller parameters', async () => {
  const path = '/Reports/Headers';
  const query = { reportView: 'ReportData' };
  const result = await runCli(['-f', 'json', 'reports', 'headers']);
  expect(requests).toEqual([{ method: 'GET', path, query, contentType: 'application/json', body: null }]);
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stderr)).toMatchObject({
    type: 'request_explain',
    data: { method: 'GET', path, query, read_only_safe: true },
  });
  const explained = JSON.parse(result.stderr);
  expect(explained.data.query).toEqual(query);
  expect(JSON.parse(result.stdout)).toEqual([{ name: 'Name', field: 'Name' }]);
  const help = await runCli(['reports', 'headers', '--help']);
  expect(help.stdout).not.toContain('--display');
});

it.each([
  { endpoint: 'Buffering', method: 'syncPlayBuffering' },
  { endpoint: 'Ready', method: 'syncPlayReady' },
] as const)('sends a required JSON body from the $endpoint client helper', async ({ endpoint, method }) => {
  const path = '/SyncPlay/' + endpoint;
  const client = new JellyfinApiClient({ serverUrl, apiKey: 'synthetic-key', timeout: 5000, outputFormat: 'json' });
  const original = process.env.JELLYFIN_EXPLAIN;
  const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  try {
    process.env.JELLYFIN_EXPLAIN = '1';
    const result = await Promise.allSettled([client[method]()]);
    expect(requests).toEqual([{ method: 'POST', path, query: {}, contentType: 'application/json', body: {} }]);
    expect(result).toEqual([{ status: 'fulfilled', value: undefined }]);
    expect(stderr).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(stderr.mock.calls[0]?.[0]))).toMatchObject({
      type: 'request_explain',
      data: { method: 'POST', path, body: {}, read_only_safe: false },
    });
  } finally {
    stderr.mockRestore();
    if (original === undefined) delete process.env.JELLYFIN_EXPLAIN;
    else process.env.JELLYFIN_EXPLAIN = original;
  }
});
