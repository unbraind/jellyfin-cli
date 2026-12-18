import { afterAll, beforeAll, expect, it } from 'vitest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

let bundle: string | undefined;

beforeAll(async () => {
  if (process.versions.bun || process.platform === 'win32') return;
  const bun = (process.env.PATH ?? '').split(delimiter)
    .map((directory) => join(directory, 'bun'))
    .find(existsSync);
  if (!bun) return;

  // Use the shipped Node build so each PTY child starts without a TS loader.
  bundle = mkdtempSync(join(tmpdir(), 'jf-terminal-build-'));
  writeFileSync(join(bundle, 'package.json'), '{"type":"module"}');
  const child = Bun.spawn([
    bun, 'build', 'src/cli.ts', 'tests/fixtures/setup-terminal-input.ts',
    '--root', '.', '--outdir', bundle, '--target', 'node',
  ], { stdout: 'pipe', stderr: 'pipe' });
  const [, diagnostic, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  expect(code, diagnostic).toBe(0);
}, 30000);

afterAll(() => {
  if (bundle) rmSync(bundle, { recursive: true, force: true });
});

it.skipIf(process.platform === 'win32').each([
  { behavior: 'keeps setup credentials hidden and restores input modes', args: [], count: '6 terminal cases passed' },
  ...['setup', 'wizard'].flatMap((entry) => [
    {
      behavior: `cancels every ${entry} prompt without side effects`,
      args: ['--cancel', entry],
      count: '18 setup cancellation cases passed, plus 2 unexpected stream error cases',
    },
    ...['hangup', 'sighup'].map((mode) => ({
      behavior: `cancels every ${entry} prompt on terminal ${mode}`,
      args: [`--${mode}`, entry],
      count: `7 setup ${mode} cases passed`,
    })),
  ]),
])('$behavior in a real terminal', async ({ args, count }) => {
  const runtime = process.versions.bun
    ? [process.execPath, 'src/cli.ts']
    : bundle
      ? [process.execPath, join(bundle, 'src/cli.js')]
      : [process.execPath, '--import', 'tsx', 'src/cli.ts'];
  const hostBin = mkdtempSync(join(tmpdir(), 'jf-terminal-host-gh-'));
  const hostGhCalls = join(hostBin, 'calls');
  try {
    // Model an authenticated host like release CI, where this would prompt.
    // This tests host isolation, not the authenticated star flow: the fixture
    // shadows this command with an observable stub that reports unavailable.
    writeFileSync(join(hostBin, 'gh'), [
      '#!/bin/sh',
      'printf "called\\n" >> "$SETUP_TERMINAL_GH_LOG"',
      'case "$*" in',
      '  --version|"auth status") exit 0 ;;',
      '  *) exit 1 ;;',
      'esac',
      '',
    ].join('\n'), { mode: 0o755 });
    // Use the repository's Bun/Node subprocess boundary: unrelated Bun tests
    // mock node:child_process.spawnSync globally and must not replace this PTY.
    const child = Bun.spawn(['python3', 'tests/fixtures/setup-terminal.py', ...args, ...runtime], {
      env: {
        ...process.env,
        PATH: `${hostBin}${delimiter}${process.env.PATH ?? ''}`,
        GH_TOKEN: 'synthetic-github-token',
        SETUP_TERMINAL_GH_LOG: hostGhCalls,
        ...(bundle && { SETUP_TERMINAL_PRELOAD: join(bundle, 'tests/fixtures/setup-terminal-input.js') }),
      },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    expect(code, stderr).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain(count);
    expect(existsSync(hostGhCalls)).toBe(false);
  } finally {
    rmSync(hostBin, { recursive: true, force: true });
  }
}, 100000);
