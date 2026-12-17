import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decode } from '@toon-format/toon';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { JellyfinApiClient } from '../../src/api/client.js';
import { MediaApi } from '../../src/api/media.js';
import { runCliInProcess } from '../utils/run-cli-in-process.js';

const pluginActions = [
  ['merge-episodes', 'MergeEpisodes', 'mergeEpisodeVersions', 'episode merge'],
  ['merge-movies', 'MergeMovies', 'mergeMovieVersions', 'movie merge'],
  ['split-episodes', 'SplitEpisodes', 'splitEpisodeVersions', 'episode split'],
  ['split-movies', 'SplitMovies', 'splitMovieVersions', 'movie split'],
] as const;
const legacyConfiguration = {
  ServerName: 'Synthetic server',
  MetadataPath: '/media/metadata',
  MetadataNetworkPath: 'legacy/metadata',
  FutureField: { Enabled: true },
};
const configPath = '/System/Configuration';
const itemId = '11111111-1111-1111-1111-111111111111';
const requests: { method: string | undefined; url: string | undefined; body: string; token: string | undefined }[] = [];
let server: Server;
let serverUrl: string;
let configDir: string;

beforeEach(async () => {
  requests.length = 0;
  configDir = mkdtempSync(join(tmpdir(), 'jf-87-contracts-'));
  server = createServer(async (request, response) => {
    request.setEncoding('utf8');
    let body = '';
    for await (const chunk of request) body += chunk;
    const token = /^MediaBrowser .+, Token="([^"]*)"$/u.exec(request.headers.authorization ?? '')?.[1];
    requests.push({ method: request.method, url: request.url, body, token });
    if (token !== 'stub-token') {
      response.writeHead(401).end();
    } else if (request.method === 'POST' && pluginActions.some(([, route]) => request.url === '/MergeVersions/' + route)) {
      response.writeHead(body ? 400 : 204).end();
    } else if (request.method === 'GET' && request.url === configPath) {
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(legacyConfiguration));
    } else if (request.method === 'POST' && request.url === configPath) {
      response.writeHead(204).end();
    } else {
      response.writeHead(404).end();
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
 * Runs the CLI with an empty profile directory and a synthetic loopback server.
 * @param args - CLI arguments.
 * @param apiKey - Synthetic API key, or an empty string to exercise URL-only mode.
 * @param userId - Configured user ID, or empty to exercise suppressed discovery.
 * @returns Captured exit status, stdout, and stderr.
 */
function runCli(args: string[], apiKey = 'stub-token', userId = apiKey ? 'stub-user' : '') {
  return runCliInProcess(args, {
    HOME: configDir,
    XDG_CONFIG_HOME: configDir,
    JELLYFIN_CONFIG_DIR: configDir,
    JELLYFIN_SERVER_URL: serverUrl,
    JF_SERVER_URL: undefined,
    JELLYFIN_API_KEY: apiKey,
    JF_API_KEY: undefined,
    JELLYFIN_USER_ID: userId,
    JF_USER_ID: undefined,
    JELLYFIN_USERNAME: '',
    JF_USER: undefined,
    JELLYFIN_PASSWORD: '',
    JF_PASSWORD: undefined,
    JELLYFIN_READ_ONLY: '',
    JELLYFIN_EXPLAIN: '',
  });
}

it.each(pluginActions)('%s refuses unsafe invocations before sending requests', async (name, _route, method) => {
  const help = await runCli(['videos', name, '--help']);
  expect(help.code).toBe(0);
  expect(help.stdout).toContain('Jellyfin authentication');
  expect(help.stdout).toContain('12.0.1 requires elevated credentials');

  const missing = await runCli(['videos', name]);
  expect(missing.code).toBe(1);
  expect(missing.stderr).toContain('--confirm');

  const excess = await runCli(['videos', name, '--confirm', itemId]);
  expect(excess.code).toBe(1);
  expect(excess.stderr).toContain('too many arguments');

  const readOnly = await runCli(['--read-only', 'videos', name, '--confirm']);
  expect(readOnly.code).toBe(1);
  expect(readOnly.stderr).toContain('read-only');

  const client = new JellyfinApiClient({ serverUrl, apiKey: 'stub-token' });
  await expect(Reflect.apply(client[method], client, [[itemId]])).rejects.toThrow('library-wide');
  expect(requests).toEqual([]);
});

it.each(pluginActions)('%s sends a bodyless request and reports library scope', async (name, route, _method, operation) => {
  for (const format of ['json', 'toon']) {
    const result = await runCli(['videos', name, '--confirm', '-f', format]);
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    const output = { success: true, message: 'Library-wide ' + operation + ' completed' };
    expect(format === 'json' ? JSON.parse(result.stdout) : decode(result.stdout))
      .toEqual(format === 'json' ? output : { type: 'message', data: output });
    expect(requests.splice(0)).toEqual([
      { method: 'POST', url: '/MergeVersions/' + route, body: '', token: 'stub-token' },
    ]);
  }
});

it.each([
  {
    command: 'hls-url', flags: ['--audio-stream', '0', '--subtitle-stream', '-1', '--max-bitrate', '5000'],
    path: '/Videos/' + itemId + '/master.m3u8', type: 'hls_url',
    query: { mediaSourceId: itemId, audioStreamIndex: '0', subtitleStreamIndex: '-1', videoBitRate: '5000' },
  },
  {
    command: 'audio-hls-master-url', flags: ['--max-bitrate', '5000'],
    path: '/Audio/' + itemId + '/master.m3u8', type: 'audio_hls_master_url',
    query: { mediaSourceId: itemId, maxStreamingBitrate: '5000' },
  },
  {
    command: 'audio-hls-variant-url', flags: ['--media-source', 'source & alternate'],
    path: '/Audio/' + itemId + '/main.m3u8', type: 'audio_hls_variant_url',
    query: { mediaSourceId: 'source & alternate' },
  },
  {
    command: 'hls-legacy-url', flags: ['old playlist'], path: '/Videos/' + itemId + '/hls/old%20playlist/stream.m3u8',
    type: 'hls_legacy_url', query: {}, extra: { playlist_id: 'old playlist' },
  },
  {
    command: 'hls-audio-segment-url', flags: ['existing segment'], path: '/Audio/' + itemId + '/hls/existing%20segment/stream.mp3',
    type: 'hls_audio_segment_url', query: {}, extra: { segment_id: 'existing segment' },
  },
])('$command prints its 10.11 URL without contacting the server', async ({ command, flags, path, type, query, extra }) => {
  for (const format of ['json', 'toon']) {
    const result = await runCli(['media', command, itemId, ...flags, '-f', format], '');
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    const payload = (format === 'json' ? JSON.parse(result.stdout) : decode(result.stdout)) as {
      url?: string; type?: string; data?: { url: string };
    };
    if (format === 'toon') expect(payload.type).toBe(type);
    const data = format === 'toon' ? payload.data : payload;
    const url = new URL(data?.url ?? '');
    expect(url.origin).toBe(serverUrl);
    expect(url.pathname).toBe(path);
    expect(Object.fromEntries(url.searchParams)).toEqual(query);
    expect(data).toEqual({ url: url.href, item_id: itemId, ...extra });
  }
  expect(requests).toEqual([]);
});

it('builds a URL without discovering users when a key is configured', async () => {
  const result = await runCli(['media', 'hls-url', itemId, '--explain', '-f', 'json'], 'stub-token', '');
  expect(result.code).toBe(0);
  expect(result.stderr).toBe('');
  expect(requests).toEqual([]);
  const url = new URL(JSON.parse(result.stdout).url as string);
  expect(Object.fromEntries(url.searchParams)).toEqual({ mediaSourceId: itemId });
});

it('preserves explicit master media sources in both client implementations', () => {
  const options = { mediaSourceId: 'alternate source', maxStreamingBitrate: 5000 };
  const clients = [new JellyfinApiClient({ serverUrl }), new MediaApi({ serverUrl })] as const;
  for (const client of clients) {
    const url = new URL(client.getHlsMasterPlaylistUrl(itemId, options));
    expect(url.pathname).toBe('/Videos/' + itemId + '/master.m3u8');
    expect(Object.fromEntries(url.searchParams)).toEqual({ mediaSourceId: 'alternate source', videoBitRate: '5000' });
  }
  const audio = new URL(clients[0].getAudioHlsMasterPlaylistUrl(itemId, options));
  expect(Object.fromEntries(audio.searchParams)).toEqual({ mediaSourceId: 'alternate source', maxStreamingBitrate: '5000' });
  expect(requests).toEqual([]);
});

it('keeps older and unknown configuration fields through export and replacement', async () => {
  const json = await runCli(['system', 'config', '-f', 'json']);
  const toon = await runCli(['system', 'config', '-f', 'toon']);
  expect(json.code).toBe(0);
  expect(toon.code).toBe(0);
  expect(decode(toon.stdout)).toEqual({ type: 'server_config', data: legacyConfiguration });
  expect(JSON.parse(json.stdout)).toEqual(legacyConfiguration);

  const update = await runCli(['system', 'update-config', '--data', json.stdout, '-f', 'json']);
  expect(update.code).toBe(0);
  expect(JSON.parse(update.stdout)).toEqual({ success: true, message: 'Server configuration updated' });
  expect(requests).toEqual([
    { method: 'GET', url: configPath, body: '', token: 'stub-token' },
    { method: 'GET', url: configPath, body: '', token: 'stub-token' },
    { method: 'POST', url: configPath, body: JSON.stringify(legacyConfiguration), token: 'stub-token' },
  ]);
});
