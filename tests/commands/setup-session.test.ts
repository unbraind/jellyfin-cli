import { decode } from '@toon-format/toon';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { useLoopbackFetch } from '../utils/fetch-scope.js';
import { runCliInProcess } from '../utils/run-cli-in-process.js';

const loginPath = '/Users/AuthenticateByName';
const username = 'stub-user';
const password = 'stub-password';
const apiKey = 'stub-key';
const errorMessage = 'Authentication failed. Check username and password.';

const requests: {
  method: string | undefined;
  path: string | undefined;
  authorization: string | undefined;
  legacyToken: string | undefined;
}[] = [];
let server: Server;
let serverUrl: string;
let home: string;
let settingsPath: string;
let loginUserId: string | undefined;
let rejectLogin: boolean;
let logins: number;

useLoopbackFetch();

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'jellyfin-setup-session-'));
  settingsPath = join(home, 'settings.json');
  requests.length = 0;
  loginUserId = 'login-user';
  rejectLogin = false;
  logins = 0;
  server = createServer((request, response) => {
    const { method, url: path } = request;
    requests.push({
      method, path, authorization: request.headers.authorization,
      legacyToken: request.headers['x-emby-token']?.toString(),
    });
    response.setHeader('content-type', 'application/json');
    if (method === 'POST' && path === loginPath) {
      request.resume();
      logins += 1;
      if (rejectLogin) {
        response.writeHead(401).end('{}');
        return;
      }
      response.end(JSON.stringify({ User: { Id: loginUserId, Name: username }, AccessToken: `session-${logins}` }));
    } else if (method === 'GET' && path === '/System/Info/Public') {
      response.end(JSON.stringify({ ServerName: 'Stub', Version: '10.11.6', Id: 'stub-server' }));
    } else if (method === 'GET' && path === '/Users') {
      response.end(JSON.stringify([
        { Id: 'admin-user', Name: 'admin', Policy: { IsAdministrator: true } },
        { Id: 'matched-user', Name: 'STUB-USER' },
      ]));
    } else {
      response.writeHead(404).end('{}');
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Loopback stub did not bind to a TCP port');
  serverUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  rmSync(home, { recursive: true, force: true });
});

/**
 * Runs setup with only the test profile and its loopback server available.
 * @param command - The setup command or wizard alias.
 * @param format - The runtime output format.
 * @param key - The API key when exercising key-based authentication.
 * @returns Captured exit status and output from setup.
 */
function runSetup(command: string[], format: 'json' | 'toon', key?: string) {
  return runCliInProcess([...command, '--non-interactive', '--format', format], {
    HOME: home,
    XDG_CONFIG_HOME: home,
    JELLYFIN_CONFIG_DIR: home,
    JELLYFIN_SERVER_URL: serverUrl,
    JELLYFIN_USERNAME: username,
    JELLYFIN_PASSWORD: key ? undefined : password,
    JELLYFIN_API_KEY: key,
    JELLYFIN_USER_ID: undefined,
    JELLYFIN_TIMEOUT: '4000',
    JELLYFIN_OUTPUT_FORMAT: 'yaml',
    JELLYFIN_EXPLAIN: undefined,
    JF_SERVER_URL: undefined,
    JF_USER: undefined,
    JF_PASSWORD: undefined,
    JF_API_KEY: undefined,
    JF_USER_ID: undefined,
    JF_TIMEOUT: undefined,
    JF_FORMAT: undefined,
  });
}

/** Extracts the method and path in the order each request reached the stub. */
function requestOrder(): string[] {
  return requests.map(({ method, path }) => `${method} ${path}`);
}

it.each([
  { command: ['setup'], format: 'json', authenticatedId: 'login-user', userId: 'login-user' },
  { command: ['setup', 'wizard'], format: 'toon', authenticatedId: 'login-user', userId: 'login-user' },
  { command: ['setup', '--api-key', ''], format: 'json', authenticatedId: undefined, userId: 'matched-user' },
] as const)('reuses one password session for $command ($format, login ID $authenticatedId)', async ({
  command, format, authenticatedId, userId,
}) => {
  loginUserId = authenticatedId;
  const result = await runSetup([...command], format);
  expect(result.code).toBe(0);
  expect(result.stderr).toBe('');
  const lookup = requests.at(-1);
  expect({ logins, authorization: lookup?.authorization, legacyToken: lookup?.legacyToken }).toEqual({
    logins: 1, authorization: expect.stringMatching(/^MediaBrowser .*, Token="session-1"$/), legacyToken: undefined,
  });
  expect(requestOrder()).toEqual(['GET /System/Info/Public', `POST ${loginPath}`, 'GET /Users']);

  const fields = { setup_complete: true, username, user_id: userId, output_format: 'yaml' };
  if (format === 'toon') {
    expect(decode(result.stdout.slice(result.stdout.lastIndexOf('type: setup_complete')))).toMatchObject({
      type: 'setup_complete', data: fields,
    });
  } else {
    expect(JSON.parse(result.stdout.slice(result.stdout.lastIndexOf('\n{')))).toMatchObject(fields);
  }
  expect(readFileSync(settingsPath, 'utf8')).toBe(JSON.stringify({
    defaultServer: { serverUrl, username, password, userId, outputFormat: 'yaml', timeout: 4000 },
  }, null, 2));
});

it.each([
  { command: ['setup'], format: 'json', stderr: `{\n  "error": "${errorMessage}"\n}\n` },
  { command: ['setup', 'wizard'], format: 'toon', stderr: `type: error\ndata:\n  error: ${errorMessage}\n` },
] as const)('reports a rejected password after one attempt in $format', async ({ command, format, stderr }) => {
  rejectLogin = true;
  const result = await runSetup([...command], format);
  expect(result.code).toBe(1);
  expect(result.stderr).toBe(stderr);
  expect(requestOrder()).toEqual(['GET /System/Info/Public', `POST ${loginPath}`]);
  expect(existsSync(settingsPath)).toBe(false);
});

it('uses an API key to resolve the named user without logging in', async () => {
  const result = await runSetup(['setup'], 'json', apiKey);
  expect(result.code).toBe(0);
  expect(result.stderr).toBe('');
  expect(requestOrder()).toEqual(['GET /System/Info/Public', 'GET /Users']);
  expect(requests[1]).toMatchObject({
    authorization: expect.stringMatching(/^MediaBrowser .*, Token="stub-key"$/), legacyToken: undefined,
  });
  expect(readFileSync(settingsPath, 'utf8')).toBe(JSON.stringify({
    defaultServer: { serverUrl, apiKey, username, userId: 'matched-user', outputFormat: 'yaml', timeout: 4000 },
  }, null, 2));
});
