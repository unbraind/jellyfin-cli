import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decode } from '@toon-format/toon';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { runCliInProcess } from '../utils/run-cli-in-process.js';

const item = '11111111-1111-1111-1111-111111111111';
const user = '22222222-2222-2222-2222-222222222222';
const key = 'stub-key+&=';
const session = 'stub-session+&=';
const loginPath = '/Users/AuthenticateByName';

const profiles = {
  anonymous: {},
  key: { JELLYFIN_API_KEY: key },
  password: { JELLYFIN_USERNAME: 'stub-user', JELLYFIN_PASSWORD: 'stub-password' },
  configuredUser: { JELLYFIN_API_KEY: key, JELLYFIN_USER_ID: user },
  incomplete: { JELLYFIN_USERNAME: 'stub-user' },
};

const video = '/Videos/' + item;
const audio = '/Audio/' + item;
const itemPath = '/Items/' + item;
const itemData = { item_id: item };
const sourceFlag = ['--media-source', 'alternate source'];
const videoFlags = [...sourceFlag, '--audio-stream', '0', '--subtitle-stream', '2', '--max-bitrate', '5000'];
const audioFlags = [...sourceFlag, '--audio-stream', '0', '--max-bitrate', '5000'];
const videoQuery = '?mediaSourceId=alternate+source&audioStreamIndex=0&subtitleStreamIndex=2&videoBitRate=5000';
const audioQuery = '?mediaSourceId=alternate+source&audioStreamIndex=0&audioBitRate=5000';

const offlineCases = [
  { args: ['media', 'video-stream-url', item, ...videoFlags], type: 'video_stream_url',
    path: video + '/stream' + videoQuery, data: { ...itemData, container: null } },
  { args: ['media', 'video-stream-url', item, '--container', 'mp4', ...videoFlags], type: 'video_stream_url',
    path: video + '/stream.mp4' + videoQuery, data: { ...itemData, container: 'mp4' } },
  { args: ['media', 'audio-stream-url', item, ...audioFlags], type: 'audio_stream_url',
    path: audio + '/stream' + audioQuery, data: { ...itemData, container: null, universal: false } },
  { args: ['media', 'audio-stream-url', item, '--container', 'aac', ...audioFlags], type: 'audio_stream_url',
    path: audio + '/stream.aac' + audioQuery, data: { ...itemData, container: 'aac', universal: false } },
  { args: ['media', 'audio-stream-url', item, '--universal', ...audioFlags], type: 'audio_stream_url',
    path: audio + '/universal?mediaSourceId=alternate+source&maxStreamingBitrate=5000',
    configuredQuery: '&userId=' + user, data: { ...itemData, container: null, universal: true } },
  { args: ['media', 'kodi-strm-url', 'movie type', item], type: 'kodi_strm_url',
    path: '/Kodi/movie%20type/' + item + '/file.strm', data: { type: 'movie type', id: item, parent_id: null } },
  { args: ['media', 'kodi-strm-url', 'episode', item, '--parent-id', 'parent id'], type: 'kodi_strm_url',
    path: '/Kodi/episode/parent%20id/' + item + '/file.strm', data: { type: 'episode', id: item, parent_id: 'parent id' } },
  { args: ['media', 'branding-css-url'], type: 'branding_css_url', path: '/Branding/Css.css', data: {} },
  { args: ['trickplay', 'hls-url', item, '320', ...sourceFlag], type: 'trickplay_hls_url',
    path: video + '/Trickplay/320/tiles.m3u8?mediaSourceId=alternate+source', data: { ...itemData, width: '320' } },
  { args: ['trickplay', 'tile-url', item, '320', '0', ...sourceFlag], type: 'trickplay_tile_url',
    path: video + '/Trickplay/320/0.jpg?mediaSourceId=alternate+source', data: { ...itemData, width: '320', index: '0' } },
  { args: ['items', 'stream-url', item, ...videoFlags], type: 'stream_url', path: video + '/stream' + videoQuery, data: itemData },
  { args: ['items', 'audio-url', item, ...audioFlags], type: 'audio_url', path: audio + '/stream' + audioQuery, data: itemData },
  { args: ['items', 'image-url', item, '--max-width', '320'], type: 'image_url', path: itemPath + '/Images/Primary?maxWidth=320', data: itemData },
  { args: ['items', 'subtitle-url', item, 'source', '2', '--format-type', 'vtt'], type: 'subtitle_url',
    path: video + '/source/Subtitles/2/Stream.vtt?mediaSourceId=source&index=2&format=vtt', data: { ...itemData, stream_index: '2' } },
  { args: ['branding', 'splashscreen-url'], type: 'splashscreen', path: '/Branding/Splashscreen', data: {} },
  { args: ['images', 'url', item, 'Primary'], type: 'image_url',
    path: itemPath + '/Images/Primary', data: { ...itemData, image_type: 'Primary' } },
  { args: ['images', 'user', user], type: 'user_image_url', path: '/Users/' + user + '/Images/Primary', data: { user_id: user } },
  ...([
    ['artist', 'Artists'],
    ['genre', 'Genres'],
    ['music-genre', 'MusicGenres'],
    ['person', 'Persons'],
    ['studio', 'Studios'],
  ] as const).map(([name, route]) => ({
    args: ['images', name + '-url', 'stub-entity', 'Primary', '--index', '0'],
    type: name.replace('-', '_') + '_image_url',
    path: '/' + route + '/stub-entity/Images/Primary/0',
    data: { entity_name: 'stub-entity', image_type: 'Primary' },
  })),
];

const tokenCases = [
  { args: ['media', 'item-file-url', item], type: 'item_file_url', path: itemPath + '/File' },
  { args: ['items', 'download-url', item], type: 'download_url', path: itemPath + '/Download' },
];

const requests: { method: string | undefined; url: string | undefined; body: string }[] = [];
let server: Server;
let serverUrl: string;
let configDir: string;
let rejectLogin: boolean;

beforeEach(async () => {
  requests.length = 0;
  rejectLogin = false;
  configDir = mkdtempSync(join(tmpdir(), 'jf-url-printers-'));
  server = createServer(async (request, response) => {
    request.setEncoding('utf8');
    let body = '';
    for await (const chunk of request) body += chunk;
    requests.push({ method: request.method, url: request.url, body });
    response.setHeader('content-type', 'application/json');
    if (request.method === 'POST' && request.url === loginPath) {
      if (rejectLogin) {
        response.writeHead(401).end('{}');
      } else {
        response.end(JSON.stringify({ User: { Id: user }, AccessToken: session }));
      }
    } else if (request.method === 'GET' && request.url === '/Users') {
      response.end(JSON.stringify([{ Id: user }]));
    } else {
      response.writeHead(404).end('{}');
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
 * Runs a URL printer with a fresh configuration directory and controlled credentials.
 * @param args - URL printer and its arguments.
 * @param profile - Synthetic credentials to expose to the invocation.
 * @returns Exit status and captured output.
 */
function runCli(args: string[], profile: keyof typeof profiles) {
  return runCliInProcess(args, {
    HOME: configDir,
    XDG_CONFIG_HOME: configDir,
    JELLYFIN_CONFIG_DIR: configDir,
    JELLYFIN_SERVER_URL: serverUrl,
    JELLYFIN_API_KEY: undefined,
    JELLYFIN_USER_ID: undefined,
    JELLYFIN_USERNAME: undefined,
    JELLYFIN_PASSWORD: undefined,
    JF_SERVER_URL: undefined,
    JF_API_KEY: undefined,
    JF_USER_ID: undefined,
    JF_USER: undefined,
    JF_PASSWORD: undefined,
    ...profiles[profile],
  });
}

it.each(offlineCases)('prints $args without requests', async ({ args, type, path, configuredQuery, data }) => {
  for (const [profile, format] of [
    ['anonymous', 'json'], ['key', 'json'], ['password', 'toon'], ['configuredUser', 'toon'],
  ] as const) {
    const result = await runCli([...args, '--format', format], profile);
    expect(requests, profile).toEqual([]);
    expect(result.code, result.stderr).toBe(0);
    expect(result.stderr).toBe('');
    const url = serverUrl + path + (profile === 'configuredUser' ? configuredQuery ?? '' : '');
    const expected = { url, ...data };
    if (format === 'toon') {
      expect(decode(result.stdout)).toEqual({ type, data: expected });
    } else {
      expect(JSON.parse(result.stdout)).toEqual(expected);
    }
  }
});

it.each(tokenCases)('only logs in for a missing token in $args', async ({ args, type, path }) => {
  const withKey = await runCli([...args, '--format', 'json'], 'key');
  expect(requests).toEqual([]);
  expect(withKey.code, withKey.stderr).toBe(0);
  expect(withKey.stderr).toBe('');
  expect(JSON.parse(withKey.stdout)).toEqual({ url: serverUrl + path + '?ApiKey=stub-key%2B%26%3D', ...itemData });

  const withPassword = await runCli([...args, '--format', 'toon'], 'password');
  expect(requests).toEqual([
    { method: 'POST', url: loginPath, body: JSON.stringify({ Username: 'stub-user', Pw: 'stub-password' }) },
  ]);
  expect(withPassword.code, withPassword.stderr).toBe(0);
  expect(withPassword.stderr).toBe('');
  expect(decode(withPassword.stdout)).toEqual({
    type, data: { url: serverUrl + path + '?ApiKey=stub-session%2B%26%3D', ...itemData },
  });
});

it.each(tokenCases)('requires credentials for $args', async ({ args }) => {
  for (const profile of ['anonymous', 'incomplete'] as const) {
    const result = await runCli([...args, '--format', 'json'], profile);
    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(JSON.parse(result.stderr)).toEqual({
      success: false,
      error: 'Configure an API key or a username and password to print this URL.',
    });
  }
  expect(requests).toEqual([]);
});

it.each(tokenCases)('reports a rejected login for $args', async ({ args }) => {
  rejectLogin = true;
  const result = await runCli([...args, '--format', 'json'], 'password');
  expect(result.code).toBe(1);
  expect(result.stdout).toBe('');
  expect(JSON.parse(result.stderr)).toMatchObject({ success: false, error: expect.stringMatching(/^Authentication failed:/) });
  expect(requests).toEqual([
    { method: 'POST', url: loginPath, body: JSON.stringify({ Username: 'stub-user', Pw: 'stub-password' }) },
  ]);
});
