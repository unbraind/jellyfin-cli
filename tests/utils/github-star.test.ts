import { EventEmitter } from 'node:events';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('node:child_process', () => ({
  spawnSync: vi.fn(),
}));

vi.mock('node:readline/promises', () => ({
  createInterface: vi.fn(),
}));

vi.mock('../../src/utils/config.js', () => ({
  isGithubStarred: vi.fn(),
  markGithubStarred: vi.fn(),
  isGithubStarPrompted: vi.fn(),
  markGithubStarPrompted: vi.fn(),
}));

import * as childProcess from 'node:child_process';
import * as readline from 'node:readline/promises';
import * as configModule from '../../src/utils/config.js';
import { promptGithubStar } from '../../src/utils/github-star.js';

const mockSpawn = childProcess.spawnSync as ReturnType<typeof vi.fn>;
const mockCreateInterface = readline.createInterface as ReturnType<typeof vi.fn>;
const mockIsStarred = configModule.isGithubStarred as ReturnType<typeof vi.fn>;
const mockMarkStarred = configModule.markGithubStarred as ReturnType<typeof vi.fn>;
const mockIsPrompted = configModule.isGithubStarPrompted as ReturnType<typeof vi.fn>;
const mockMarkPrompted = configModule.markGithubStarPrompted as ReturnType<typeof vi.fn>;

function spawnOk() {
  return {
    status: 0,
    error: undefined,
    stdout: Buffer.from(''),
    stderr: Buffer.from(''),
    pid: 1,
    signal: null,
    output: [],
  };
}

function spawnFail() {
  return {
    status: 1,
    error: undefined,
    stdout: Buffer.from(''),
    stderr: Buffer.from(''),
    pid: 1,
    signal: null,
    output: [],
  };
}

/** Supplies an answer through the readline promise interface. */
function mockRl(answer: string) {
  const rl = Object.assign(new EventEmitter(), {
    question: vi.fn().mockResolvedValue(answer),
    close: vi.fn(),
  });
  mockCreateInterface.mockReturnValue(rl);
  return rl;
}

describe('promptGithubStar', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsStarred.mockReturnValue(false);
    mockIsPrompted.mockReturnValue(false);
    Object.defineProperty(process.stdin, 'isTTY', { value: true, configurable: true });
    Object.defineProperty(process.stdout, 'isTTY', { value: true, configurable: true });
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    logSpy.mockRestore();
    Object.defineProperty(process.stdin, 'isTTY', { value: true, configurable: true });
    Object.defineProperty(process.stdout, 'isTTY', { value: true, configurable: true });
  });

  it('skips when stdin is not a TTY', async () => {
    Object.defineProperty(process.stdin, 'isTTY', { value: false, configurable: true });
    await promptGithubStar();
    expect(mockSpawn).not.toHaveBeenCalled();
    expect(mockMarkPrompted).not.toHaveBeenCalled();
  });

  it('skips when stdout is not a TTY', async () => {
    Object.defineProperty(process.stdout, 'isTTY', { value: false, configurable: true });
    await promptGithubStar();
    expect(mockSpawn).not.toHaveBeenCalled();
    expect(mockMarkPrompted).not.toHaveBeenCalled();
  });

  it('skips when the command has already consumed stdin', async () => {
    mockSpawn.mockReturnValue(spawnFail());
    const previous = Object.getOwnPropertyDescriptor(process.stdin, 'readableEnded');
    Object.defineProperty(process.stdin, 'readableEnded', { value: true, configurable: true });
    try {
      await promptGithubStar();
      expect(mockSpawn).not.toHaveBeenCalled();
      expect(mockCreateInterface).not.toHaveBeenCalled();
    } finally {
      if (previous) {
        Object.defineProperty(process.stdin, 'readableEnded', previous);
      } else {
        Reflect.deleteProperty(process.stdin, 'readableEnded');
      }
    }
  });

  it('skips when already starred in local cache', async () => {
    mockIsStarred.mockReturnValue(true);
    await promptGithubStar();
    expect(mockSpawn).not.toHaveBeenCalled();
  });

  it('skips when prompt was already handled in local cache', async () => {
    mockIsPrompted.mockReturnValue(true);
    await promptGithubStar();
    expect(mockSpawn).not.toHaveBeenCalled();
  });

  it('prints repo link and caches prompt when gh is not installed', async () => {
    mockSpawn.mockReturnValue({ status: 1, error: new Error('not found') });

    await promptGithubStar();

    expect(mockMarkStarred).not.toHaveBeenCalled();
    expect(mockMarkPrompted).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('https://github.com/unbraind/jellyfin-cli'));
  });

  it('prints repo link and caches prompt when gh is not authenticated', async () => {
    mockSpawn
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnFail());

    await promptGithubStar();

    expect(mockMarkStarred).not.toHaveBeenCalled();
    expect(mockMarkPrompted).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('https://github.com/unbraind/jellyfin-cli'));
  });

  it('marks both starred and prompted cache when repo is already starred via API', async () => {
    mockSpawn
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnOk());

    await promptGithubStar();

    expect(mockMarkStarred).toHaveBeenCalledTimes(1);
    expect(mockMarkPrompted).toHaveBeenCalledTimes(1);
    expect(mockCreateInterface).not.toHaveBeenCalled();
  });

  it('stars repo and caches when user answers yes', async () => {
    mockSpawn
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnFail())
      .mockReturnValueOnce(spawnOk());
    mockRl('y');

    await promptGithubStar();

    expect(mockMarkStarred).toHaveBeenCalledTimes(1);
    expect(mockMarkPrompted).toHaveBeenCalledTimes(1);
    expect(mockSpawn).toHaveBeenCalledWith('gh', ['api', '--method', 'PUT', 'user/starred/unbraind/jellyfin-cli'], expect.any(Object));
  });

  it('treats Enter as yes and stars repo', async () => {
    mockSpawn
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnFail())
      .mockReturnValueOnce(spawnOk());
    mockRl('');

    await promptGithubStar();

    expect(mockMarkStarred).toHaveBeenCalledTimes(1);
    expect(mockMarkPrompted).toHaveBeenCalledTimes(1);
  });

  it('does not star when user answers no and still caches prompt', async () => {
    mockSpawn
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnFail());
    mockRl('n');

    await promptGithubStar();

    expect(mockMarkStarred).not.toHaveBeenCalled();
    expect(mockMarkPrompted).toHaveBeenCalledTimes(1);
    const putCalls = mockSpawn.mock.calls.filter(
      (call: unknown[]) => Array.isArray(call[1]) && (call[1] as string[]).includes('--method'),
    );
    expect(putCalls).toHaveLength(0);
  });

  it('prints manual link and caches prompt when star API call fails', async () => {
    mockSpawn
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnOk())
      .mockReturnValueOnce(spawnFail())
      .mockReturnValueOnce(spawnFail());
    mockRl('y');

    await expect(promptGithubStar()).resolves.toBeUndefined();

    expect(mockMarkStarred).not.toHaveBeenCalled();
    expect(mockMarkPrompted).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('https://github.com/unbraind/jellyfin-cli'));
  });

  it('uses cached prompt state to avoid repeated gh checks', async () => {
    let prompted = false;
    mockIsPrompted.mockImplementation(() => prompted);
    mockMarkPrompted.mockImplementation(() => {
      prompted = true;
    });
    mockSpawn.mockReturnValue({ status: 1, error: new Error('not found') });

    await promptGithubStar();
    await promptGithubStar();

    expect(mockSpawn).toHaveBeenCalledTimes(1);
    expect(mockMarkPrompted).toHaveBeenCalledTimes(1);
  });
});
