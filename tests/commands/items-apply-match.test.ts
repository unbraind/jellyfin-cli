import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decode } from '@toon-format/toon';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RemoteSearchResult } from '../../src/types/index.js';
import { runCliInProcess } from '../utils/run-cli-in-process.js';

const itemId = '11111111-1111-1111-1111-111111111111';
const applyPath = `/Items/RemoteSearch/Apply/${itemId}`;
const selected: RemoteSearchResult = {
  Name: 'Synthetic Album',
  SearchProviderName: 'MusicBrainz',
  ProviderIds: { MusicBrainzAlbum: 'album-42' },
  Overview: 'A complete overview. '.repeat(8),
  IndexNumber: 1,
  IndexNumberEnd: null,
  ParentIndexNumber: 2,
  AlbumArtist: { Name: 'Synthetic Artist', ProviderIds: { MusicBrainzArtist: 'artist-42' } },
  Artists: [{ Name: 'Synthetic Guest' }],
};
const requests: {
  method: string;
  path: string;
  query: Record<string, string>;
  contentType: string | null;
  body: unknown;
}[] = [];
let server: Server;
let serverUrl: string;
let configDir: string;

beforeEach(async () => {
  requests.length = 0;
  configDir = mkdtempSync(join(tmpdir(), 'jf-apply-match-'));
  server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', serverUrl);
    const method = request.method ?? '';
    request.setEncoding('utf8');
    let text = '';
    for await (const chunk of request) text += chunk;
    requests.push({
      method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      contentType: request.headers['content-type'] ?? null,
      body: text ? JSON.parse(text) as unknown : null,
    });
    response.setHeader('Content-Type', 'application/json');
    if (url.pathname === `/Items/${itemId}`) {
      response.end(JSON.stringify({ Name: 'Local Album' }));
    } else if (url.pathname === '/Items/RemoteSearch/MusicAlbum') {
      response.end(JSON.stringify([{ Name: 'Different Album' }, selected]));
    } else if (url.pathname === applyPath && method === 'POST' && text) {
      response.writeHead(204).end();
    } else {
      response.writeHead(400).end(JSON.stringify({ error: 'Unexpected request or missing body' }));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Loopback stub did not bind to a TCP port');
  serverUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  rmSync(configDir, { recursive: true, force: true });
});

/**
 * Runs the CLI with loopback-only configuration and no authentication discovery.
 * @param args - Command-line arguments following the executable.
 * @returns Captured exit status, stdout, and stderr.
 */
function runCli(args: string[]) {
  return runCliInProcess(args, {
    JELLYFIN_CONFIG_DIR: configDir,
    JELLYFIN_SERVER_URL: serverUrl,
    JELLYFIN_API_KEY: 'synthetic-key',
    JELLYFIN_USER_ID: 'synthetic-user',
    JELLYFIN_READ_ONLY: '',
    JELLYFIN_EXPLAIN: '',
  });
}

describe('items identify and apply-match', () => {
  it.each(['json', 'toon'])('applies the selected identify result from %s output', async (format) => {
    const identify = await runCli(['-f', format, 'items', 'identify', itemId, '--type', 'MusicAlbum']);
    expect(identify.code).toBe(0);
    const matches = format === 'json'
      ? JSON.parse(identify.stdout)
      : (decode(identify.stdout) as { type: string; data: unknown }).data;
    expect(matches).toEqual([
      expect.objectContaining({ name: 'Different Album' }),
      expect.objectContaining({ name: selected.Name, result: selected }),
    ]);
    const result = (matches as { result: unknown }[])[1]?.result;
    const replaceImages = format === 'json';
    const applied = await runCli([
      '--explain', '-f', format, 'items', 'apply-match', itemId, '--body-json', JSON.stringify(result),
      ...(replaceImages ? ['--replace-images'] : []),
    ]);
    expect(requests.map((request) => request.path)).toEqual([
      `/Items/${itemId}`, '/Items/RemoteSearch/MusicAlbum', applyPath,
    ]);
    expect(requests.at(-1)).toEqual({
      method: 'POST',
      path: applyPath,
      query: replaceImages ? { replaceAllImages: 'true' } : {},
      contentType: 'application/json',
      body: selected,
    });
    expect(applied.code).toBe(0);
    const explained = JSON.parse(applied.stderr);
    expect(explained).toMatchObject({
      type: 'request_explain',
      data: { method: 'POST', path: applyPath, read_only_safe: false, body: {
        Name: selected.Name,
        SearchProviderName: selected.SearchProviderName,
        ProviderIds: selected.ProviderIds,
      } },
    });
    expect(explained.data.query ?? {}).toEqual(replaceImages ? { replaceAllImages: true } : {});
    const message = { message: `Metadata match applied to item ${itemId}`, success: true };
    expect(format === 'json' ? JSON.parse(applied.stdout) : decode(applied.stdout))
      .toEqual(format === 'json' ? message : { type: 'message', data: message });
  });

  it.each([
    [[], 'required option'],
    [['--body-json', '{broken'], 'Expected valid RemoteSearchResult JSON'],
    [['--body-json', '[]'], 'Expected one non-empty RemoteSearchResult object'],
    [['--body-json', 'null'], 'Expected one non-empty RemoteSearchResult object'],
    [['--body-json', '{}'], 'Expected one non-empty RemoteSearchResult object'],
    [['--body-json', '42'], 'Expected one non-empty RemoteSearchResult object'],
  ])('rejects unusable input %j before sending a request', async (args, message) => {
    const result = await runCli(['items', 'apply-match', itemId, ...args]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(message);
    expect(requests).toEqual([]);
  });

  it('documents the same apply-match options in both API entries and CLI help', async () => {
    const result = await runCli(['items', 'apply-match', '--help']);
    expect(result.code).toBe(0);
    const docs = readFileSync('docs/api.md', 'utf8');
    const sections = [...docs.matchAll(/^#{2,3} items apply-match\n([\s\S]*?)(?=^#{1,6} )/gm)];
    expect(sections).toHaveLength(2);
    for (const [, section = ''] of sections) {
      expect(section).toContain('jf items apply-match <itemId> --body-json <json> [--replace-images]');
      expect(section).not.toMatch(/--provider-ids/);
      const options = [...section.matchAll(/^\| `(--[a-z-]+)[^\x60]*` \|/gm)].map((match) => match[1]);
      expect(options).toEqual(['--body-json', '--replace-images']);
      for (const option of options) expect(result.stdout).toContain(option);
    }
    expect(result.stdout).not.toMatch(/--provider(?:-ids)?\s/);
  });

  it('documents how items root uses the configured user', async () => {
    const result = await runCli(['items', 'root', '--help']);
    const docs = readFileSync('docs/api.md', 'utf8');
    const section = docs.match(/^## items root\n([\s\S]*?)(?=^#{1,6} )/m)?.[1];
    expect(result.code).toBe(0);
    expect(result.stdout).not.toContain('--user-id');
    expect(section).toContain('Get the root virtual folder for the current user.');
    expect(section).toContain('jf items root [-f format]');
    expect(section).not.toContain('--user-id');
  });
});
