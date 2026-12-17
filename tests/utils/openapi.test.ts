import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  extractOpenApiOperations,
  fetchOpenApiDocument,
  fetchOpenApiDocumentWithOptions,
  fetchOfficialOpenApiDocument,
  filterOpenApiOperations,
  getOpenApiStats,
  matchOperationsForCommandIntent,
  summarizeOpenApi,
} from '../../src/utils/openapi.js';
import { isOpenApiOperationReadOnlySafe } from '../../src/utils/openapi-safety.js';

const CONFIG = {
  serverUrl: 'http://127.0.0.1:8096',
  apiKey: 'test-key',
  timeout: 5000,
};

function rejectLocalSchemaCandidates(fetchMock: Mock): void {
  fetchMock
    .mockResolvedValueOnce(new Response('failed', { status: 500 }))
    .mockResolvedValueOnce(new Response('missing', { status: 404 }))
    .mockResolvedValueOnce(new Response('missing', { status: 404 }));
}

describe('openapi utils', () => {
  const originalFetch = globalThis.fetch;
  const originalConfigDir = process.env.JELLYFIN_CONFIG_DIR;
  let fallbackConfigDir: string | undefined;

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
    if (fallbackConfigDir) {
      rmSync(fallbackConfigDir, { recursive: true, force: true });
      fallbackConfigDir = undefined;
    }
    if (originalConfigDir === undefined) delete process.env.JELLYFIN_CONFIG_DIR;
    else process.env.JELLYFIN_CONFIG_DIR = originalConfigDir;
  });

  it('summarizes paths, operations, and tags', () => {
    const summary = summarizeOpenApi({
      info: { version: '10.11.6' },
      paths: {
        '/Users': {
          get: { tags: ['Users'] },
          post: { tags: ['Users'] },
        },
        '/System/Info/Public': {
          get: { tags: ['System'] },
        },
      },
    });

    expect(summary.pathCount).toBe(2);
    expect(summary.operationCount).toBe(3);
    expect(summary.serverVersion).toBe('10.11.6');
    expect(summary.topTags).toEqual([
      { tag: 'Users', operations: 2 },
      { tag: 'System', operations: 1 },
    ]);
  });

  it('extracts operations with read-only safety metadata', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Users': {
          get: { tags: ['Users'], operationId: 'GetUsers', summary: 'List users' },
          post: { tags: ['Users'], operationId: 'CreateUser', summary: 'Create user' },
        },
      },
    });

    expect(operations).toEqual([
      {
        method: 'GET',
        path: '/Users',
        operationId: 'GetUsers',
        summary: 'List users',
        tags: ['Users'],
        deprecated: false,
        readOnlySafe: true,
      },
      {
        method: 'POST',
        path: '/Users',
        operationId: 'CreateUser',
        summary: 'Create user',
        tags: ['Users'],
        deprecated: false,
        readOnlySafe: false,
      },
    ]);
  });

  it('keeps state-changing plugin GET routes outside read-only operation scope', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/meilisearch/reindex': { get: { operationId: 'Reindex' } },
        '/user_usage_stats/user_manage/prune': { get: { operationId: 'PruneUnknownUsers' } },
        '/meilisearch/status': { get: { operationId: 'GetStatus' } },
      },
    });

    expect(operations.map(({ operationId, readOnlySafe }) => ({ operationId, readOnlySafe })))
      .toEqual([
        { operationId: 'Reindex', readOnlySafe: false },
        { operationId: 'GetStatus', readOnlySafe: true },
        { operationId: 'PruneUnknownUsers', readOnlySafe: false },
      ]);
  });

  it('fails closed for every known state-changing plugin GET contract', () => {
    const stateChangingGetPaths = [
      '/meilisearch/reconnect',
      '/meilisearch/reindex',
      '/TelegramNotifierApi/TestNotifier',
      '/user_usage_stats/load_backup',
      '/user_usage_stats/save_backup',
      '/user_usage_stats/user_manage/add',
      '/user_usage_stats/user_manage/prune',
      '/user_usage_stats/user_manage/remove',
    ];

    expect(stateChangingGetPaths.every((path) =>
      !isOpenApiOperationReadOnlySafe('get', path))).toBe(true);
    expect(isOpenApiOperationReadOnlySafe('GET', '/MEILISEARCH/REINDEX')).toBe(false);
    expect(isOpenApiOperationReadOnlySafe('POST', '/System/Info/Public')).toBe(false);
    expect(isOpenApiOperationReadOnlySafe('GET', '/System/Info/Public')).toBe(true);
  });

  it('filters operations by method, tag, path prefix, and search', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Users': {
          get: { tags: ['Users'], summary: 'List users' },
          post: { tags: ['Users'], summary: 'Create user' },
        },
        '/System/Info/Public': {
          get: { tags: ['System'], summary: 'Public info' },
        },
      },
    });

    const filtered = filterOpenApiOperations(operations, {
      method: 'GET',
      tag: 'Users',
      pathPrefix: '/Users',
      search: 'list',
    });
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.path).toBe('/Users');
    expect(filtered[0]?.method).toBe('GET');
  });

  it('filters operations by read-only safety', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Users': {
          get: { tags: ['Users'], summary: 'List users' },
          post: { tags: ['Users'], summary: 'Create user' },
        },
      },
    });

    const readOnly = filterOpenApiOperations(operations, { readOnlySafe: true });
    expect(readOnly).toHaveLength(1);
    expect(readOnly[0]?.method).toBe('GET');

    const mutating = filterOpenApiOperations(operations, { readOnlySafe: false });
    expect(mutating).toHaveLength(1);
    expect(mutating[0]?.method).toBe('POST');
  });

  it('matches operations for command intent with ranked scores', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Users': {
          get: { tags: ['Users'], summary: 'List users' },
        },
        '/System/Info/Public': {
          get: { tags: ['System'], summary: 'Public info' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'users list');
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0]?.path).toBe('/Users');
    expect(matches[0]?.score).toBeGreaterThan(0);
    expect(matches[0]?.matchedOn.some((reason) => reason.includes('path:user'))).toBe(true);
  });

  it('fetches openapi from fallback candidate path', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            info: { version: '10.11.6' },
            paths: { '/System/Info/Public': { get: { tags: ['System'] } } },
          }),
          { headers: { 'content-type': 'application/json' } },
        ),
      );

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await fetchOpenApiDocument(CONFIG);
    expect(result.sourcePath).toBe('/openapi.json');
    expect(Object.keys(result.document.paths ?? {})).toContain('/System/Info/Public');
  });

  it('throws when server URL is missing', async () => {
    await expect(fetchOpenApiDocument({
      serverUrl: '',
    })).rejects.toThrow('Missing server URL');
  });

  it('throws for invalid openapi payload when no valid candidate is found', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            info: { version: '10.11.6' },
          }),
          { headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(fetchOpenApiDocument(CONFIG, { officialFallback: false })).rejects.toThrow(
      /OpenAPI schema not reachable\. Tried 3 path\(s\):.*\/swagger\/v1\/swagger\.json => HTTP 404/,
    );
  });

  it('honors preferred endpoint path before default candidates', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            info: { version: '10.11.6' },
            paths: { '/Custom/OpenApi': { get: { tags: ['Custom'] } } },
          }),
          { headers: { 'content-type': 'application/json' } },
        ),
      );

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await fetchOpenApiDocumentWithOptions(CONFIG, { endpointPath: 'custom/openapi.json' });
    expect(result.sourcePath).toBe('/custom/openapi.json');
    expect(Object.keys(result.document.paths ?? {})).toContain('/Custom/OpenApi');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:8096/custom/openapi.json');
  });

  it('uses and privately caches the exact official schema without forwarding auth', async () => {
    fallbackConfigDir = mkdtempSync(join(tmpdir(), 'jf-openapi-fallback-'));
    process.env.JELLYFIN_CONFIG_DIR = fallbackConfigDir;
    const officialDocument = {
      info: { version: '10.11.11' },
      paths: { '/System/Ping': { get: { tags: ['System'] } } },
    };
    const fetchMock = vi.fn();
    rejectLocalSchemaCandidates(fetchMock);
    fetchMock
      .mockResolvedValueOnce(Response.json({ Version: '10.11.11' }))
      .mockResolvedValueOnce(Response.json(officialDocument));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await fetchOpenApiDocument(CONFIG);

    expect(result.sourceKind).toBe('official');
    expect(result.sourcePath).toBe(
      'https://repo.jellyfin.org/files/openapi/stable/jellyfin-openapi-10.11.11.json',
    );
    expect(result.cachePath).toContain('jellyfin-openapi-10.11.11.json');
    expect(JSON.parse(readFileSync(result.cachePath!, 'utf-8'))).toEqual(officialDocument);
    expect(statSync(result.cachePath!).mode & 0o777).toBe(0o600);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({ Authorization: expect.stringMatching(/^MediaBrowser .+, Token="test-key"$/) });
    expect(fetchMock.mock.calls[3]?.[1]?.headers).toBeUndefined();
    expect(fetchMock.mock.calls[4]?.[1]?.headers).toBeUndefined();

    fetchMock.mockReset();
    rejectLocalSchemaCandidates(fetchMock);
    fetchMock.mockResolvedValueOnce(Response.json({ Version: '10.11.11' }));
    const cachedResult = await fetchOpenApiDocument(CONFIG);
    expect(cachedResult.sourceKind).toBe('cache');
    expect(cachedResult.document).toEqual(officialDocument);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('rejects official and cached schemas whose declared version differs from the server', async () => {
    fallbackConfigDir = mkdtempSync(join(tmpdir(), 'jf-openapi-version-'));
    process.env.JELLYFIN_CONFIG_DIR = fallbackConfigDir;
    const cacheDir = join(fallbackConfigDir, 'cache', 'openapi');
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(
      join(cacheDir, 'jellyfin-openapi-10.11.11.json'),
      JSON.stringify({ info: { version: '10.10.0' }, paths: { '/Cached': { get: {} } } }),
    );
    const fetchMock = vi.fn();
    rejectLocalSchemaCandidates(fetchMock);
    fetchMock
      .mockResolvedValueOnce(Response.json({ Version: '10.11.11' }))
      .mockResolvedValueOnce(Response.json({
        info: { version: '10.10.0' },
        paths: { '/Official': { get: {} } },
      }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(fetchOpenApiDocument(CONFIG)).rejects.toThrow(
      'Invalid or version-mismatched OpenAPI payload',
    );
  });

  it('fetches explicitly opted-in preview artifacts without forwarding auth', async () => {
    fallbackConfigDir = mkdtempSync(join(tmpdir(), 'jf-openapi-preview-'));
    process.env.JELLYFIN_CONFIG_DIR = fallbackConfigDir;
    const previewDocument = {
      info: { version: '12.0.0' },
      paths: { '/System/Ping': { get: { tags: ['System'] } } },
    };
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json(previewDocument));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await fetchOfficialOpenApiDocument(CONFIG, '12.0-rc3', {
      allowPrerelease: true,
    });

    expect(result.sourceKind).toBe('official');
    expect(result.document).toEqual(previewDocument);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://repo.jellyfin.org/files/openapi/stable/jellyfin-openapi-12.0-rc3.json',
    );
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toBeUndefined();
  });

  it('rejects unavailable and version-mismatched official artifacts', async () => {
    fallbackConfigDir = mkdtempSync(join(tmpdir(), 'jf-openapi-official-errors-'));
    process.env.JELLYFIN_CONFIG_DIR = fallbackConfigDir;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('missing', { status: 404 }))
      .mockResolvedValueOnce(Response.json({
        info: { version: '10.10.0' },
        paths: { '/Wrong': { get: {} } },
      }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(fetchOfficialOpenApiDocument(CONFIG, '10.11.11')).rejects.toThrow(
      'Official OpenAPI artifact unavailable for 10.11.11: HTTP 404',
    );
    await expect(fetchOfficialOpenApiDocument(CONFIG, '10.11.11')).rejects.toThrow(
      'Official OpenAPI artifact has an invalid API version for 10.11.11',
    );
  });

  it('returns empty list when intent has no meaningful tokens', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Users': {
          get: { tags: ['Users'], summary: 'List users' },
        },
      },
    });

    expect(matchOperationsForCommandIntent(operations, ' /  - _ ')).toEqual([]);
  });

  it('matches command intent on tag and summary metadata', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/People/Search': {
          get: { tags: ['Metadata'], summary: 'Lookup persons remotely', operationId: 'LookupPerson' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'metadata lookup');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.matchedOn).toEqual(expect.arrayContaining(['tag:metadata', 'meta:lookup']));
  });

  it('matches hyphenated commands to camel-cased OpenAPI paths/tags', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/MediaSegments/{itemId}': {
          get: { tags: ['MediaSegments'], summary: 'Get item segments', operationId: 'GetItemSegments' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'media segments');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.path).toBe('/MediaSegments/{itemId}');
    expect(matches[0]?.score).toBeGreaterThanOrEqual(3);
  });

  it('prioritizes specific subcommand tokens over broad command group matches', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/MediaSegments/{itemId}': {
          get: { tags: ['MediaSegments'], summary: 'Get item segments', operationId: 'GetItemSegments' },
        },
        '/Items/{itemId}/ExternalIdInfos': {
          get: { tags: ['ItemLookup'], summary: 'Get external IDs', operationId: 'GetExternalIdInfos' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'media external-id-infos');
    expect(matches).toHaveLength(2);
    expect(matches[0]?.path).toBe('/Items/{itemId}/ExternalIdInfos');
    expect(matches[1]?.path).toBe('/MediaSegments/{itemId}');
  });

  it('sorts command intent matches by score, then depth, then method/path', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Library': {
          get: { tags: ['Library'], summary: 'List library entries', operationId: 'GetLibrary' },
          post: { tags: ['Library'], summary: 'List library entries', operationId: 'PostLibrary' },
        },
        '/Library/Items': {
          get: { tags: ['Library'], summary: 'List library entries', operationId: 'GetLibraryItems' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'library');
    const methodsForLibrary = matches.filter((entry) => entry.path === '/Library').map((entry) => entry.method);
    expect(matches[0]?.path).toBe('/Library');
    expect(matches[1]?.path).toBe('/Library');
    expect(methodsForLibrary).toEqual(['GET', 'POST']);
  });

  it('sorts same-score/same-depth matches by path name', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Alpha': {
          get: { tags: ['Media'], summary: 'Inspect media', operationId: 'InspectMediaAlpha' },
        },
        '/Beta': {
          get: { tags: ['Media'], summary: 'Inspect media', operationId: 'InspectMediaBeta' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'media inspect');
    expect(matches).toHaveLength(2);
    expect(matches[0]?.path).toBe('/Alpha');
    expect(matches[1]?.path).toBe('/Beta');
  });

  it('prefers read-only operations for read-only command intents', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Items': {
          get: { tags: ['Items'], summary: 'List items', operationId: 'GetItems' },
          delete: { tags: ['Library'], summary: 'Delete items', operationId: 'DeleteItems' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'items list');
    expect(matches[0]?.method).toBe('GET');
    expect(matches[0]?.readOnlySafe).toBe(true);
  });

  it('maps health command intent to ping endpoints via alias expansion', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/System/Ping': {
          get: { tags: ['System'], summary: 'Ping system', operationId: 'GetPingSystem' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'system health');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.path).toBe('/System/Ping');
    expect(matches[0]?.score).toBeGreaterThanOrEqual(3);
  });

  it('treats url token as low-signal to avoid penalizing intent matches', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Items/{itemId}/Images/{imageType}': {
          get: { tags: ['Image'], summary: 'Get image by URL', operationId: 'GetItemImage' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'images url');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.path).toBe('/Items/{itemId}/Images/{imageType}');
    expect(matches[0]?.score).toBeGreaterThanOrEqual(3);
  });

  it('expands userdata intent token to map user-data endpoints', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/UserItems/{itemId}/UserData': {
          get: { tags: ['UserData'], summary: 'Get user data', operationId: 'GetItemUserData' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'userdata get');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.path).toBe('/UserItems/{itemId}/UserData');
    expect(matches[0]?.score).toBeGreaterThanOrEqual(3);
  });

  it('maps devices rename intent to the device options endpoint', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Devices': {
          delete: { tags: ['Devices'], summary: 'Delete device', operationId: 'DeleteDevice' },
          get: { tags: ['Devices'], summary: 'List devices', operationId: 'GetDevices' },
        },
        '/Devices/Options': {
          post: { tags: ['Devices'], summary: 'Update device options', operationId: 'UpdateDeviceOptions' },
        },
      },
    });

    const matches = matchOperationsForCommandIntent(operations, 'devices rename');
    expect(matches).toHaveLength(3);
    expect(matches[0]?.path).toBe('/Devices/Options');
    expect(matches[0]?.method).toBe('POST');
    expect(matches[0]?.score).toBeGreaterThan(matches[1]?.score ?? 0);
  });

  it('filters out operations when tag or search terms do not match', () => {
    const operations = extractOpenApiOperations({
      paths: {
        '/Users': {
          get: { tags: ['Users'], summary: 'List users' },
        },
      },
    });

    const noTagMatch = filterOpenApiOperations(operations, { tag: 'System' });
    expect(noTagMatch).toEqual([]);

    const noSearchMatch = filterOpenApiOperations(operations, { search: 'nonexistent-token' });
    expect(noSearchMatch).toEqual([]);
  });

  it('returns unavailable stats when no openapi endpoint is reachable', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('connection refused'));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const stats = await getOpenApiStats(CONFIG);
    expect(stats.available).toBe(false);
    expect(stats.error).toContain('connection refused');
  });
});
