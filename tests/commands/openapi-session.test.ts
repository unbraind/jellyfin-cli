import { decode } from '@toon-format/toon';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type RequestListener, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { apiOperationDocument } from '../fixtures/api-operation.js';
import { openApiLoopbackFetch } from '../fixtures/openapi-loopback-fetch.js';
import { useTestFetch } from '../utils/fetch-scope.js';
import { runCliInProcess } from '../utils/run-cli-in-process.js';

const login = 'POST /Users/AuthenticateByName';
const schema = 'GET /api-docs/openapi.json';
const publicInfo = 'GET /System/Info/Public';
const users = 'GET /Users';
const read = 'GET /Users/user-1';
const mutate = 'POST /Users/New';
const key = 'stub-key';
const info = { ServerName: 'Stub', Version: '10.11.11', Id: 'stub-server' };
const user = { Id: 'user-1', Name: 'Stub user' };
const manifest = { version: 1, requests: [
  { id: 'user', operation_id: 'GetUserById', path_params: { userId: 'user-1' } },
  { id: 'again', operation_id: 'GetUserById', path_params: { userId: 'user-1' } },
] };

type RecordedRequest = { route: string; token?: string | undefined };
const localRequests: RecordedRequest[] = [];
const fallbackRequests: { path: string | undefined; authorization: string | undefined }[] = [];
const servers: Server[] = [];
let serverOrigin: string;
let fallbackOrigin: string;
let home: string;
let useFallback: boolean;
let publicSchema: boolean;
let rejectLogin: boolean;
let loginCount: number;

/**
 * Starts a disposable HTTP stub.
 * @param listener - Handler for the fixture server.
 * @returns The bound loopback origin.
 */
async function listen(listener: RequestListener): Promise<string> {
  const server = createServer(listener);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Stub did not bind to a TCP port');
  return `http://127.0.0.1:${address.port}`;
}

useTestFetch(Object.assign(
  (input: string | URL | Request, init?: RequestInit) => openApiLoopbackFetch(serverOrigin, fallbackOrigin)(input, init),
  { preconnect: globalThis.fetch.preconnect },
));

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'jellyfin-openapi-session-'));
  localRequests.length = fallbackRequests.length = loginCount = 0;
  useFallback = publicSchema = rejectLogin = false;
  serverOrigin = await listen((request, response) => {
    const route = `${request.method} ${request.url}`;
    const token = request.headers.authorization?.match(/, Token="([^"]+)"$/)?.[1];
    localRequests.push({ route, token });
    request.resume();
    response.setHeader('content-type', 'application/json');
    switch (route) {
      case login:
        loginCount += 1;
        if (rejectLogin) response.writeHead(401).end('{}');
        else response.end(JSON.stringify({ User: user, AccessToken: `session-${loginCount}` }));
        break;
      case schema:
        if (!token && !publicSchema) response.writeHead(401).end('{}');
        else if (useFallback) response.writeHead(404).end('{}');
        else response.end(JSON.stringify(apiOperationDocument));
        break;
      case publicInfo:
        response.end(JSON.stringify(info));
        break;
      case users:
        response.end(JSON.stringify([user]));
        break;
      case read:
        response.end(JSON.stringify(user));
        break;
      case mutate:
        response.writeHead(204).end();
        break;
      default:
        response.writeHead(404).end('{}');
    }
  });
  fallbackOrigin = await listen((request, response) => {
    fallbackRequests.push({ path: request.url, authorization: request.headers.authorization });
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(apiOperationDocument));
  });
  writeFileSync(join(home, 'batch.json'), JSON.stringify(manifest));
});

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  })));
  rmSync(home, { recursive: true, force: true });
});

/**
 * Runs the CLI against the test servers with fresh configuration.
 * @param args - Command arguments.
 * @param apiKey - Optional key used alongside the password to check precedence.
 * @returns Process-style output and exit status.
 */
async function invoke(args: string[], apiKey?: string) {
  writeFileSync(join(home, 'settings.json'), JSON.stringify({ defaultServer: {
    serverUrl: serverOrigin, username: 'stub-user', password: 'stub-password', apiKey, userId: user.Id,
  } }));
  const isolated = {
    HOME: home,
    XDG_CONFIG_HOME: home,
    JELLYFIN_CONFIG_DIR: home,
    JELLYFIN_OPENAPI_OFFICIAL_FALLBACK: '1',
  };
  if (process.env.VITEST === 'true') return runCliInProcess(args, isolated);

  const preload = './tests/fixtures/openapi-loopback-fetch.ts';
  const env = {
    ...process.env,
    ...isolated,
    JF_TEST_SERVER_ORIGIN: serverOrigin,
    JF_TEST_FALLBACK_ORIGIN: fallbackOrigin,
  };
  try {
    const { stdout, stderr } = await promisify(execFile)('bun', ['--preload', preload, 'src/cli.ts', ...args], { env });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const result = error as { code?: number; stdout: string; stderr: string };
    if (typeof result.code !== 'number') throw error;
    return { code: result.code, stdout: result.stdout, stderr: result.stderr };
  }
}

const cases = [
  { command: ['config', 'doctor', '--require-auth', '--require-openapi'], type: 'config_doctor',
    requests: [users, schema], output: { checks: { auth_ok: true, openapi_available: true } } },
  { command: ['api', 'get', 'GetUserById', '--path-param', 'userId=user-1'], type: 'api_operation_response',
    requests: [schema, read], output: { operation_id: 'GetUserById', status: 200, data: user } },
  { command: ['api', 'mutate', 'CreateUser', '--confirm', '--body-json', '{"Name":"Test"}'],
    type: 'api_operation_response', requests: [schema, mutate], output: { operation_id: 'CreateUser', status: 204 } },
  { command: ['api', 'batch', '--file'], type: 'api_batch_response',
    requests: [schema, read, read], output: { success_count: 2, failure_count: 0 } },
  { command: ['api', 'inspect', 'GetUserById'], type: 'api_operation',
    requests: [schema], output: { operation_id: 'GetUserById' } },
  { command: ['api', 'batch', '--dry-run', '--file'], type: 'api_batch_plan',
    requests: [schema], output: { dry_run: true, request_count: 2 } },
];

/**
 * Checks command output and every request carrying an access token.
 * @param testCase - Expected command behavior.
 * @param format - CLI output format.
 * @param apiKey - Optional API key for the invocation.
 */
async function verify(testCase: typeof cases[number], format: 'json' | 'toon', apiKey?: string): Promise<void> {
  const { command, type, requests, output } = testCase;
  const args = command.at(-1) === '--file' ? [...command, join(home, 'batch.json')] : command;
  const result = await invoke([...args, '--format', format], apiKey);
  expect(result.code, result.stderr).toBe(0);
  expect(result.stderr).toBe('');

  if (format === 'toon') expect(decode(result.stdout)).toMatchObject({ type, data: output });
  else expect(JSON.parse(result.stdout)).toMatchObject(output);
  expect({ logins: loginCount, requests: localRequests.filter(({ token }) => token) }).toEqual({
    logins: apiKey ? 0 : 1,
    requests: requests.map((route) => ({ route, token: apiKey ?? 'session-1' })),
  });
  expect(fallbackRequests).toEqual([]);
  if (!apiKey && type !== 'config_doctor') {
    expect(localRequests.slice(0, 3)).toEqual([
      { route: schema }, { route: login }, { route: schema, token: 'session-1' },
    ]);
  }
}

it.each(cases)('reuses one password session for $command in JSON', (testCase) => verify(testCase, 'json'));
it.each(cases)('reuses one password session for $command in TOON', (testCase) => verify(testCase, 'toon'));
it.each(cases)('uses only the API key for $command', (testCase) => {
  const expected = testCase.type === 'config_doctor'
    ? { ...testCase, requests: [publicInfo, ...testCase.requests] }
    : testCase;
  return verify(expected, 'json', key);
});

it.each([{ auth: 'password', apiKey: undefined }, { auth: 'key', apiKey: key }])(
  'keeps the official fallback unauthenticated with $auth auth',
  async ({ apiKey }) => {
    useFallback = true;
    const result = await invoke([...cases[1]!.command, '--format', 'json'], apiKey);
    expect(result.code, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ openapi_source: 'official', status: 200 });
    expect(fallbackRequests).toEqual([{
      path: '/files/openapi/stable/jellyfin-openapi-10.11.11.json', authorization: undefined,
    }]);
    expect(loginCount).toBe(apiKey ? 0 : 1);
    expect(localRequests.at(-1)).toEqual({ route: read, token: apiKey ?? 'session-1' });
  },
);

it('does not retry a rejected password after the doctor auth check', async () => {
  rejectLogin = true;
  const result = await invoke([...cases[0]!.command, '--format', 'json']);
  expect(result.code).toBe(1);
  expect(JSON.parse(result.stdout)).toMatchObject({
    checks: { connection_ok: true, auth_ok: false, openapi_available: true },
  });
  expect(loginCount).toBe(1);
});

it('does not retry a rejected password after falling back to the official document', async () => {
  rejectLogin = true;
  const result = await invoke([...cases[1]!.command, '--format', 'json']);
  expect(result.code).toBe(1);
  expect(result.stderr).toContain('Authentication failed:');
  expect(loginCount).toBe(1);
  expect(localRequests.some(({ route }) => route === read)).toBe(false);
});

it.each([{ testCase: cases[1]!, logins: 1 }, { testCase: cases[4]!, logins: 0 }])(
  'defers login until execution when the OpenAPI document is public ($testCase.command)',
  async ({ testCase, logins }) => {
    publicSchema = true;
    const result = await invoke([...testCase.command, '--format', 'json']);
    expect(result.code, result.stderr).toBe(0);
    expect(localRequests).toEqual([
      { route: schema },
      ...(logins ? [{ route: login }, { route: read, token: 'session-1' }] : []),
    ]);
  },
);
